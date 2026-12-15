"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import api, { API_URL } from "@/lib/api";
import { tEnum, t } from "@/lib/i18n";
import { authService } from "@/lib/auth";
import { io, Socket } from "socket.io-client";
import { Send, Plus, Search, User as UserIcon, MoreVertical, MessageSquare, Users, Paperclip, Edit, UserPlus, Trash, X, MoreHorizontal, Download, File } from "lucide-react";

import { format } from "date-fns";
import { useToast } from "@/components/ToastProvider";

type User = {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    role?: string;
    avatarUrl?: string;
};

type Message = {
    id: string;
    content: string;
    sender: User;
    createdAt: string;
    updatedAt?: string;
    attachmentUrl?: string; // Merged type
    attachmentType?: string;
    isDeleted?: boolean;
};

type Conversation = {
    id: string;
    name?: string;
    isGroup: boolean;
    participants: { user: User }[];
    messages: Message[];
    updatedAt: string;
};

export default function ChatPage() {
    const [user, setUser] = useState<any>(null);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [newMessage, setNewMessage] = useState("");
    const [socket, setSocket] = useState<Socket | null>(null);
    const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
    const [availableUsers, setAvailableUsers] = useState<User[]>([]);
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [isGroupSettingsOpen, setIsGroupSettingsOpen] = useState(false);
    const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
    const [groupName, setGroupName] = useState("");
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ type: 'message' | 'conversation', id: string } | null>(null);
    const [imageViewerOpen, setImageViewerOpen] = useState(false);
    const [viewerImageUrl, setViewerImageUrl] = useState("");
    const [isSidebarVisibleOnMobile, setIsSidebarVisibleOnMobile] = useState(true);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { addToast } = useToast();

    const getAttachmentUrl = (path: string | undefined) => {
        if (!path) return "";
        if (path.startsWith('http')) return path;

        // More robust replacement of the /api suffix
        const baseUrl = API_URL.replace(/\/api\/?$/, '');
        const cleanPath = path.startsWith('/') ? path : `/${path}`;
        return `${baseUrl}${cleanPath}`;
    };

    // Initialize User and Socket
    useEffect(() => {
        const currentUser = authService.getUser();
        if (currentUser) {
            setUser(currentUser);

            // Handle initial view state based on screen size
            if (window.innerWidth < 768 && activeConversationId) {
                setIsSidebarVisibleOnMobile(false);
            }

            // Determine Socket URL (Base URL of API)
            const socketUrl = getAttachmentUrl("");
            const newSocket = io(`${socketUrl}/chat`, {
                auth: { token: authService.getToken() },
                transports: ['websocket']
            });

            newSocket.on('connect', () => {
                console.log("Connected to chat socket");
            });

            newSocket.on('newMessage', (message: Message) => {
                setMessages((prev) => [...prev, message]);
                loadConversations();
            });

            newSocket.on('conversationUpdated', (updatedConv: Conversation) => {
                setConversations(prev => prev.map(c => c.id === updatedConv.id ? updatedConv : c));
            });

            newSocket.on('participantRemoved', ({ conversationId, userId }: { conversationId: string, userId: string }) => {
                if (userId === currentUser.id) {
                    setConversations(prev => prev.filter(c => c.id !== conversationId));
                    if (activeConversationId === conversationId) {
                        setActiveConversationId(null);
                        addToast(t("chat.youWereRemovedFromThisConversation"), "info");
                    }
                } else {
                    loadConversations();
                }
            });

            newSocket.on('messageUpdated', (updatedMsg: Message) => {
                setMessages(prev => prev.map(m => m.id === updatedMsg.id ? updatedMsg : m));
            });

            newSocket.on('messageDeleted', ({ messageId, conversationId }: { messageId: string, conversationId: string }) => {
                loadConversations();
            });

            newSocket.on('conversationDeleted', ({ conversationId }: { conversationId: string }) => {
                setConversations(prev => prev.filter(c => c.id !== conversationId));
                if (activeConversationId === conversationId) {
                    setActiveConversationId(null);
                    addToast(t("chat.thisConversationWasDeleted"), "info");
                }
            });

            setSocket(newSocket);

            return () => {
                newSocket.disconnect();
            };
        }
    }, [activeConversationId]);

    // Load Conversations
    useEffect(() => {
        loadConversations();
    }, []);

    const loadConversations = async () => {
        try {
            const res = await api.get('/chat/conversations');
            setConversations(res.data);
        } catch (err) {
            console.error("Failed to load conversations", err);
        }
    };

    // Load Messages when active conversation changes
    useEffect(() => {
        if (activeConversationId) {
            loadMessages(activeConversationId);
            if (socket) {
                socket.emit('joinConversation', activeConversationId);
            }
        }
    }, [activeConversationId, socket]);

    const loadMessages = async (id: string) => {
        try {
            const res = await api.get(`/chat/conversations/${id}/messages`);
            setMessages(res.data);
            scrollToBottom();
        } catch (err) {
            console.error("Failed to load messages", err);
        }
    };

    const scrollToBottom = () => {
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const handleSendMessage = async (e?: React.FormEvent, attachmentUrl?: string, attachmentType?: string) => {
        if (e) e.preventDefault();

        if (editingMessageId) {
            if (newMessage.trim()) {
                await handleEditMessage(editingMessageId, newMessage.trim());
            }
            return;
        }

        if ((!newMessage.trim() && !attachmentUrl) || !activeConversationId || !user || !socket) return;

        const content = newMessage.trim();

        try {
            await api.post('/chat/messages', {
                conversationId: activeConversationId,
                content: content || "",
                attachmentUrl,
                attachmentType
            });

            setNewMessage("");
            if (editingMessageId) setEditingMessageId(null);
            await loadMessages(activeConversationId);
        } catch (err) {
            addToast(t("chat.theMessageCouldNotBeSent"), "error");
        }
    };

    const handleCreateConversation = async () => {
        if (selectedUserIds.length === 0) return;

        try {
            const res = await api.post('/chat/conversations', {
                participantIds: selectedUserIds,
                isGroup: selectedUserIds.length > 1,
                name: selectedUserIds.length > 1 ? t("chat.newGroup") : undefined
            });

            setConversations(prev => [res.data, ...prev]);
            setActiveConversationId(res.data.id);
            setIsNewChatModalOpen(false);
            setSelectedUserIds([]);
            setIsSidebarVisibleOnMobile(false);
        } catch (err) {
            addToast(t("chat.theConversationCouldNotBeStarted"), "error");
        }
    };

    const openNewChatModal = async () => {
        try {
            const res = await api.get('/users/directory');
            const others = res.data.filter((u: User) => u.id !== user?.id);
            setAvailableUsers(others);
            setIsNewChatModalOpen(true);
        } catch (err) {
            addToast(t("chat.theListOfPeopleCouldNot"), "error");
        }
    };

    const toggleUserSelection = (id: string) => {
        setSelectedUserIds(prev =>
            prev.includes(id) ? prev.filter(uid => uid !== id) : [...prev, id]
        );
    };

    const handleUpdateGroup = async () => {
        if (!activeConversationId || !groupName.trim()) return;
        try {
            await api.patch(`/chat/conversations/${activeConversationId}`, { name: groupName });
            setGroupName("");
        } catch (err) {
            addToast(t("chat.theGroupNameCouldNotBe"), "error");
        }
    };

    const handleAddMembers = async () => {
        if (!activeConversationId || selectedUserIds.length === 0) return;
        try {
            await api.post(`/chat/conversations/${activeConversationId}/participants`, { userIds: selectedUserIds });
            setIsAddMemberOpen(false);
            setSelectedUserIds([]);
            addToast(t("chat.peopleAdded"));
        } catch (err) {
            addToast(t("chat.peopleCouldNotBeAdded"), "error");
        }
    };

    const handleRemoveMember = async (userId: string) => {
        if (!activeConversationId) return;
        try {
            await api.delete(`/chat/conversations/${activeConversationId}/participants/${userId}`);
            addToast(t("chat.personRemovedFromTheGroup"));
        } catch (err) {
            addToast(t("chat.thePersonCouldNotBeRemoved"), "error");
        }
    };

    const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await api.post('/chat/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            await handleSendMessage(undefined, res.data.url, res.data.type);
            addToast(t("chat.fileSent"));
        } catch (err) {
            addToast(t("chat.theFileCouldNotBeSent"), "error");
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleEditMessage = async (messageId: string, newContent: string) => {
        try {
            await api.patch(`/chat/messages/${messageId}`, { content: newContent });
            setEditingMessageId(null);
            setNewMessage("");
        } catch (err) {
            addToast(t("chat.theMessageCouldNotBeChanged"), "error");
        }
    };

    const handleDeleteMessage = async (messageId: string) => {
        setDeleteTarget({ type: 'message', id: messageId });
        setDeleteConfirmOpen(true);
    };

    const handleDeleteConversation = async () => {
        if (!activeConversationId) return;
        setDeleteTarget({ type: 'conversation', id: activeConversationId });
        setDeleteConfirmOpen(true);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;

        try {
            if (deleteTarget.type === 'message') {
                await api.delete(`/chat/messages/${deleteTarget.id}`);
                addToast(t("chat.messageDeleted"));
            } else {
                await api.delete(`/chat/conversations/${deleteTarget.id}`);
                addToast(t("chat.conversationDeleted"));
            }
        } catch (err) {
            addToast(deleteTarget.type === "message" ? t("chat.theMessageCouldNotBeDeleted") : t("chat.theConversationCouldNotBeDeleted"), "error");
        } finally {
            setDeleteConfirmOpen(false);
            setDeleteTarget(null);
        }
    };

    const handleDownloadFile = (url: string, filename?: string) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename || url.split('/').pop() || 'download';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const toggleGroupSettings = () => {
        const activeConversation = conversations.find(c => c.id === activeConversationId);
        if (activeConversation && activeConversation.isGroup) {
            setGroupName(activeConversation.name || "");
            setIsGroupSettingsOpen(!isGroupSettingsOpen);
        }
    };

    const getConversationName = (conv: Conversation) => {
        if (conv.name) return conv.name;
        const otherParticipants = conv.participants.filter(p => p.user.id !== user?.id);
        if (otherParticipants.length === 0) return t("chat.justYou");
        if (otherParticipants.length === 1) return `${otherParticipants[0].user.firstName} ${otherParticipants[0].user.lastName}`;
        return otherParticipants.map(p => p.user.firstName).join(", ");
    };

    const activeConversation = conversations.find(c => c.id === activeConversationId);

    return (
        <AppShell title={t("chat.messages")} userName={user?.firstName} userRole={user?.role}>
            <div className="flex h-[calc(100vh-10rem)] md:h-[calc(100vh-8rem)] bg-white rounded-xl md:rounded-2xl shadow-sm border border-gray-200 overflow-hidden relative">

                {/* Sidebar */}
                <div className={`${isSidebarVisibleOnMobile ? 'w-full flex' : 'hidden'} md:flex md:w-80 border-r border-gray-200 flex-col bg-gray-50/50 absolute inset-0 md:relative z-20`}>
                    <div className="p-4 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-gray-50/50 backdrop-blur-sm z-10">
                        <h2 className="font-bold text-gray-800 text-lg">{t("chat.messages2")}</h2>
                        <button
                            onClick={openNewChatModal}
                            className="p-2 bg-brand-green-100 text-brand-green-700 rounded-lg hover:bg-brand-green-200 transition-colors"
                            title={t("chat.newConversation")}
                        >
                            <Plus className="h-5 w-5" />
                        </button>
                    </div>

                    <div className="p-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                            <input
                                placeholder={t("chat.searchConversations")}
                                className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-brand-green-500 focus:border-brand-green-500"
                            />
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {conversations.length === 0 ? (
                            <div className="p-8 text-center text-gray-400">
                                <MessageSquare className="h-10 w-10 mx-auto mb-2 opacity-50" />
                                <p className="text-sm">{t("chat.noConversationsYet")}</p>
                            </div>
                        ) : (
                            conversations.map(conv => {
                                const isActive = conv.id === activeConversationId;
                                return (
                                    <div
                                        key={conv.id}
                                        onClick={() => {
                                            setActiveConversationId(conv.id);
                                            setIsSidebarVisibleOnMobile(false);
                                        }}
                                        className={`p-4 cursor-pointer hover:bg-gray-100 transition-colors border-b border-gray-100 last:border-0 ${isActive ? 'bg-white border-l-4 border-l-brand-green-500 shadow-sm' : 'border-l-4 border-l-transparent'}`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-brand-green-400 to-blue-500 flex items-center justify-center text-white font-bold shrink-0">
                                                {getConversationName(conv).charAt(0)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h3 className={`text-sm font-semibold truncate ${isActive ? 'text-gray-900' : 'text-gray-700'}`}>
                                                    {getConversationName(conv)}
                                                </h3>
                                                <p className="text-xs text-gray-500 truncate mt-0.5">
                                                    {conv.messages && conv.messages.length > 0
                                                        ? conv.messages[conv.messages.length - 1].content
                                                        : <span className="italic text-gray-400">{t("chat.noMessagesYet")}</span>}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Main Chat Area */}
                <div className={`flex-1 flex flex-col min-w-0 bg-white ${!isSidebarVisibleOnMobile ? 'flex w-full' : 'hidden md:flex'}`}>
                    {activeConversation ? (
                        <>
                            {/* Header */}
                            <div className="h-14 md:h-16 border-b border-gray-200 flex items-center justify-between px-3 md:px-6 bg-white sticky top-0 z-10">
                                <div className="flex items-center gap-2 md:gap-3">
                                    <button
                                        onClick={() => setIsSidebarVisibleOnMobile(true)}
                                        className="md:hidden p-2 text-gray-500 hover:bg-gray-100 rounded-lg mr-1"
                                    >
                                        <X className="h-5 w-5 rotate-90" />
                                    </button>
                                    <div className="h-9 w-9 md:h-10 md:w-10 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 font-bold text-base md:text-lg">
                                        {getConversationName(activeConversation).charAt(0)}
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="font-bold text-gray-900 truncate text-sm md:text-base">{getConversationName(activeConversation)}</h2>
                                        <p className="text-[10px] md:text-xs text-green-600 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-green-500 block"></span> {t("chat.online")}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 text-gray-500">
                                    <button
                                        onClick={activeConversation.isGroup ? toggleGroupSettings : handleDeleteConversation}
                                        className="p-2 hover:bg-gray-100 rounded-full transition-colors relative group"
                                        title={activeConversation.isGroup ? t("chat.groupSettings") : t("chat.deleteConversation")}
                                    >
                                        <MoreVertical className="h-5 w-5" />
                                        {!activeConversation.isGroup && (
                                            <div className="absolute right-0 top-10 w-32 bg-white shadow-xl rounded-lg p-1 hidden group-hover:block border border-gray-100">
                                                <div className="text-xs text-red-600 px-2 py-1">{t("chat.deleteConversation2")}</div>
                                            </div>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Messages */}
                            <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-gray-50/30 custom-scrollbar space-y-4">
                                {messages.map((msg, idx) => {
                                    const isMe = msg.sender?.id === user?.id;
                                    const showAvatar = idx === 0 || messages[idx - 1].sender.id !== msg.sender.id;

                                    return (
                                        <div key={msg.id} className={`flex gap-2 md:gap-3 group/msg ${isMe ? 'flex-row-reverse' : ''}`}>
                                            <div className={`h-7 w-7 md:h-8 md:w-8 rounded-full flex items-center justify-center text-[10px] md:text-xs font-bold shrink-0 ${showAvatar ? (isMe ? 'bg-brand-green-100 text-brand-green-700' : 'bg-gray-200 text-gray-700') : 'invisible'}`}>
                                                {msg.sender.firstName[0]}
                                            </div>
                                            <div className={`max-w-[85%] md:max-w-[70%] space-y-1`}>
                                                <div className={`px-3 py-2 md:px-4 md:py-2 rounded-2xl shadow-sm text-xs md:text-sm relative ${msg.isDeleted ? 'bg-gray-100 border border-gray-200 text-gray-400 italic rounded-br-none' : (isMe ? 'bg-brand-green-600 text-white rounded-br-none' : 'bg-white border border-gray-200 text-gray-800 rounded-bl-none')}`}>
                                                    {msg.isDeleted ? (
                                                        <div className="flex items-center gap-2">
                                                            <Trash className="h-3 w-3 opacity-50" />
                                                            <span>{t("chat.thisMessageWasDeleted")}</span>
                                                        </div>
                                                    ) : (
                                                        <>
                                                            {msg.attachmentUrl && (
                                                                <div className="mb-2">
                                                                    {msg.attachmentType?.startsWith('image/') ? (
                                                                        <div className="relative group/img">
                                                                            <img
                                                                                src={getAttachmentUrl(msg.attachmentUrl)}
                                                                                alt="attachment"
                                                                                className="rounded-lg max-h-48 object-cover bg-black/10 cursor-pointer hover:opacity-90 transition-opacity"
                                                                                onClick={() => {
                                                                                    setViewerImageUrl(getAttachmentUrl(msg.attachmentUrl));
                                                                                    setImageViewerOpen(true);
                                                                                }}
                                                                            />
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    handleDownloadFile(getAttachmentUrl(msg.attachmentUrl));
                                                                                }}
                                                                                className="absolute top-2 right-2 p-2 bg-black/50 hover:bg-black/70 rounded-lg opacity-0 group-hover/img:opacity-100 transition-opacity"
                                                                            >
                                                                                <Download className="h-4 w-4 text-white" />
                                                                            </button>
                                                                        </div>
                                                                    ) : msg.attachmentType?.startsWith('video/') ? (
                                                                        <div className="relative">
                                                                            <video
                                                                                src={getAttachmentUrl(msg.attachmentUrl)}
                                                                                controls
                                                                                className="rounded-lg max-h-64 w-full bg-black"
                                                                            />
                                                                            <button
                                                                                onClick={() => handleDownloadFile(getAttachmentUrl(msg.attachmentUrl))}
                                                                                className="absolute top-2 right-2 p-2 bg-black/50 hover:bg-black/70 rounded-lg"
                                                                            >
                                                                                <Download className="h-4 w-4 text-white" />
                                                                            </button>
                                                                        </div>
                                                                    ) : (
                                                                        <button
                                                                            onClick={() => handleDownloadFile(getAttachmentUrl(msg.attachmentUrl))}
                                                                            className={`flex items-center gap-2 p-2 rounded-lg w-full ${isMe ? 'bg-brand-green-700/50' : 'bg-gray-100'} hover:opacity-80 transition-opacity`}
                                                                        >
                                                                            <File className="h-4 w-4" />
                                                                            <span className="truncate max-w-[150px] underline">{t("chat.downloadFile")}</span>
                                                                            <Download className="h-4 w-4 ml-auto" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {msg.content}

                                                            {/* Message Actions */}
                                                            {isMe && !msg.isDeleted && (
                                                                <div className={`absolute top-0 ${isMe ? '-left-14 md:-left-16' : '-right-14 md:-right-16'} hidden group-hover/msg:flex gap-1 bg-white shadow-md rounded-lg p-1 border border-gray-100`}>
                                                                    <button
                                                                        onClick={() => {
                                                                            setEditingMessageId(msg.id);
                                                                            setNewMessage(msg.content);
                                                                        }}
                                                                        className="p-1 hover:bg-gray-100 rounded text-gray-600"
                                                                        title={t("common.edit2")}
                                                                    >
                                                                        <Edit className="h-3 w-3" />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleDeleteMessage(msg.id)}
                                                                        className="p-1 hover:bg-red-50 rounded text-red-600"
                                                                        title={t("common.delete")}
                                                                    >
                                                                        <Trash className="h-3 w-3" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                                <p className={`text-[10px] text-gray-400 ${isMe ? 'text-right' : 'text-left'}`}>
                                                    {new Date(msg.createdAt).toTimeString().slice(0, 5)}
                                                    {msg.updatedAt && msg.updatedAt !== msg.createdAt && <span className="ml-1 italic">{t("chat.edited")}</span>}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Input */}
                            <div className="p-3 md:p-4 bg-white border-t border-gray-200">
                                {editingMessageId && (
                                    <div className="flex items-center justify-between text-[10px] md:text-xs text-gray-500 mb-2 px-2">
                                        <span>{t("chat.editingMessage")}</span>
                                        <button onClick={() => { setEditingMessageId(null); setNewMessage(""); }} className="hover:text-gray-700">{t("common.cancel")}</button>
                                    </div>
                                )}
                                <form onSubmit={(e) => handleSendMessage(e)} className="flex gap-2 items-center">
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        className="hidden"
                                        onChange={handleUploadFile}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="p-2 md:p-3 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-all shrink-0"
                                        title={t("chat.attachFile")}
                                    >
                                        <Paperclip className="h-5 w-5" />
                                    </button>
                                    <div className="flex-1 bg-gray-100 rounded-xl px-3 py-1.5 md:px-4 md:py-2 focus-within:ring-0 focus-within:bg-gray-100 transition-all border border-transparent">
                                        <input
                                            value={newMessage}
                                            onChange={e => setNewMessage(e.target.value)}
                                            placeholder={t("chat.writeAMessage")}
                                            className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-xs md:text-sm py-1 ring-0 outline-none placeholder:text-gray-500 text-gray-900"
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={!newMessage.trim()}
                                        className="p-2 md:p-3 bg-brand-green-600 text-white rounded-xl hover:bg-brand-green-700 disabled:opacity-50 shadow-md shadow-brand-green-600/20 shrink-0"
                                    >
                                        {editingMessageId ? <Edit className="h-5 w-5" /> : <Send className="h-5 w-5" />}
                                    </button>
                                </form>
                            </div>
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
                            <div className="w-16 h-16 md:w-24 md:h-24 bg-gray-50 rounded-full flex items-center justify-center mb-4 md:mb-6">
                                <MessageSquare className="h-8 w-8 md:h-12 md:w-12 text-gray-300" />
                            </div>
                            <h3 className="text-lg md:text-xl font-bold text-gray-900 mb-2">{t("chat.messages3")}</h3>
                            <p className="max-w-xs md:max-w-md text-center text-xs md:text-sm text-gray-500">
                                {t("chat.chooseAConversationOrStartA")}
                            </p>
                            <button
                                onClick={openNewChatModal}
                                className="mt-6 md:mt-8 px-5 py-2.5 md:px-6 md:py-3 bg-brand-green-600 text-white rounded-xl font-medium hover:bg-brand-green-700 transition-all shadow-lg"
                            >
                                {t("chat.startAConversation")}
                            </button>
                        </div>
                    )}
                </div>

                {/* New Chat Modal */}
                {isNewChatModalOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
                            <div className="px-6 py-4 border-b border-gray-100">
                                <h3 className="text-lg font-bold text-gray-900">{t("chat.newMessage")}</h3>
                                <p className="text-sm text-gray-500">{t("chat.chooseWhoToWriteTo")}</p>
                            </div>
                            <div className="p-4 max-h-[50vh] overflow-y-auto">
                                <div className="mb-4">
                                    <input
                                        placeholder={t("chat.searchPeople")}
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-green-500"
                                    />
                                </div>
                                <div className="space-y-1">
                                    {availableUsers
                                        .filter(u => `${u.firstName} ${u.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()))
                                        .map(u => (
                                            <label key={u.id} className="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-lg cursor-pointer transition-colors">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedUserIds.includes(u.id)}
                                                    onChange={() => toggleUserSelection(u.id)}
                                                    className="w-4 h-4 text-brand-green-600 rounded border-gray-300"
                                                />
                                                <div className="h-8 w-8 rounded-full bg-brand-green-100 flex items-center justify-center text-xs font-bold text-brand-green-700">
                                                    {u.firstName[0]}{u.lastName[0]}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-sm font-medium text-gray-900 truncate">{u.firstName} {u.lastName}</div>
                                                    <div className="text-xs text-gray-500 truncate">{tEnum("role", u.role)}</div>
                                                </div>
                                            </label>
                                        ))}
                                </div>
                            </div>
                            <div className="p-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50">
                                <button
                                    onClick={() => setIsNewChatModalOpen(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 rounded-lg"
                                >
                                    {t("common.cancel")}
                                </button>
                                <button
                                    onClick={handleCreateConversation}
                                    disabled={selectedUserIds.length === 0}
                                    className="px-6 py-2 text-sm font-medium text-white bg-brand-green-600 hover:bg-brand-green-700 rounded-lg shadow-md"
                                >
                                    {selectedUserIds.length > 1 ? t("chat.createGroup") : t("chat.startConversation")}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Group Settings Modal */}
                {isGroupSettingsOpen && activeConversation && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
                            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
                                <h3 className="text-lg font-bold text-gray-900">{t("chat.groupSettings")}</h3>
                                <button onClick={() => setIsGroupSettingsOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
                            </div>
                            <div className="p-6">
                                <div className="mb-6">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">{t("chat.groupName")}</label>
                                    <div className="flex gap-2">
                                        <input
                                            value={groupName}
                                            onChange={e => setGroupName(e.target.value)}
                                            className="flex-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                                        />
                                        <button
                                            onClick={handleUpdateGroup}
                                            className="px-4 py-2 bg-brand-green-600 text-white rounded-lg hover:bg-brand-green-700"
                                        >
                                            {t("chat.save")}
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between items-center mb-3">
                                        <h4 className="text-sm font-medium text-gray-700">{t("chat.members", { 0: activeConversation.participants.length })}</h4>
                                        <button
                                            onClick={() => {
                                                setIsGroupSettingsOpen(false);
                                                const loadUsers = async () => {
                                                    try {
                                                        const res = await api.get('/users/directory');
                                                        const currentIds = activeConversation.participants.map(p => p.user.id);
                                                        const others = res.data.filter((u: User) => !currentIds.includes(u.id));
                                                        setAvailableUsers(others);
                                                        setIsAddMemberOpen(true);
                                                    } catch (err) {
                                                        addToast(t("chat.theListOfPeopleCouldNot"), "error");
                                                    }
                                                };
                                                loadUsers();
                                            }}
                                            className="text-xs text-brand-green-600 hover:text-brand-green-700 flex items-center gap-1 font-medium"
                                        >
                                            <UserPlus className="h-3 w-3" /> {t("chat.addPeople")}
                                        </button>
                                    </div>
                                    <div className="space-y-2 max-h-[30vh] overflow-y-auto">
                                        {activeConversation.participants.map(p => (
                                            <div key={p.user.id} className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg">
                                                <div className="flex items-center gap-3">
                                                    <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
                                                        {p.user.firstName[0]}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-medium text-gray-900 truncate">{p.user.firstName} {p.user.lastName}</p>
                                                        <p className="text-[10px] text-gray-400 truncate">{tEnum("role", p.user.role)}</p>
                                                    </div>
                                                </div>
                                                {p.user.id !== user.id && (
                                                    <button
                                                        onClick={() => handleRemoveMember(p.user.id)}
                                                        className="p-1 text-gray-400 hover:text-red-600"
                                                    >
                                                        <Trash className="h-4 w-4" />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>

                                    <div className="mt-6 pt-4 border-t border-gray-100 flex justify-center">
                                        <button
                                            onClick={() => { setIsGroupSettingsOpen(false); handleDeleteConversation(); }}
                                            className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium text-sm px-4 py-2 hover:bg-red-50 rounded-lg transition-colors"
                                        >
                                            <Trash className="h-4 w-4" /> {t("chat.deleteGroup")}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Add Member Modal */}
                {isAddMemberOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
                            <div className="px-6 py-4 border-b border-gray-100">
                                <h3 className="text-lg font-bold text-gray-900">{t("chat.addPeople2")}</h3>
                            </div>
                            <div className="p-4 max-h-[50vh] overflow-y-auto">
                                {availableUsers.length === 0 ? (
                                    <p className="text-center text-gray-500 py-4 text-sm">{t("chat.thereIsNobodyElseToAdd")}</p>
                                ) : (
                                    availableUsers.map(u => (
                                        <label key={u.id} className="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-lg cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={selectedUserIds.includes(u.id)}
                                                onChange={() => toggleUserSelection(u.id)}
                                                className="w-4 h-4 text-brand-green-600 rounded border-gray-300"
                                            />
                                            <div className="h-8 w-8 rounded-full bg-brand-green-100 flex items-center justify-center text-xs font-bold text-brand-green-700">
                                                {u.firstName[0]}{u.lastName[0]}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="text-sm font-medium text-gray-900 truncate">{u.firstName} {u.lastName}</div>
                                                <div className="text-xs text-gray-500 truncate">{tEnum("role", u.role)}</div>
                                            </div>
                                        </label>
                                    ))
                                )}
                            </div>
                            <div className="p-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50">
                                <button
                                    onClick={() => { setIsAddMemberOpen(false); setSelectedUserIds([]); }}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 rounded-lg"
                                >
                                    {t("common.cancel")}
                                </button>
                                <button
                                    onClick={handleAddMembers}
                                    disabled={selectedUserIds.length === 0}
                                    className="px-6 py-2 text-sm font-medium text-white bg-brand-green-600 hover:bg-brand-green-700 rounded-lg shadow-md"
                                >
                                    {t("chat.addPeople2")}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Delete Confirmation Modal */}
                {deleteConfirmOpen && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden text-center p-6">
                            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Trash className="h-6 w-6 text-red-600" />
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 mb-2">{t("chat.confirmDeletion")}</h3>
                            <p className="text-sm text-gray-500 mb-6">
                                {deleteTarget?.type === "message" ? t("chat.deleteThisMessageThisCannotBe") : t("chat.deleteThisConversationAndAllIts")}
                            </p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => { setDeleteConfirmOpen(false); setDeleteTarget(null); }}
                                    className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                                >
                                    {t("common.cancel")}
                                </button>
                                <button
                                    onClick={confirmDelete}
                                    className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shadow-lg shadow-red-600/20"
                                >
                                    {t("common.delete")}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Image Viewer Modal */}
                {imageViewerOpen && (
                    <div
                        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 p-4"
                        onClick={() => setImageViewerOpen(false)}
                    >
                        <button
                            onClick={() => setImageViewerOpen(false)}
                            className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors z-10"
                        >
                            <X className="h-6 w-6 text-white" />
                        </button>
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadFile(viewerImageUrl);
                            }}
                            className="absolute top-4 left-4 p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors z-10"
                        >
                            <Download className="h-6 w-6 text-white" />
                        </button>
                        <img
                            src={viewerImageUrl}
                            alt={t("chat.fullSize")}
                            className="max-w-full max-h-full object-contain animate-in zoom-in-95"
                            onClick={(e) => e.stopPropagation()}
                        />
                    </div>
                )}
            </div>
        </AppShell>
    );
}
