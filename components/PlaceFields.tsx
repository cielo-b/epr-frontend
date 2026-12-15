"use client";

import { t } from "@/lib/i18n";
import { useCommunities, usePlaces } from "@/lib/usePlaces";
import { Field, FieldRow, SearchSelect } from "./ui";

type Places = ReturnType<typeof usePlaces>;

export type PlaceFilter = { presbyteryId: string; parishId: string; communityId?: string };

/**
 * Presbytery → parish (→ community) filters for a list toolbar. Each list shows only
 * what is inside the choice before it; a picker is left out when the user can see
 * only one choice.
 */
export function PlaceFilters({
  places,
  value,
  onChange,
  community = false,
}: {
  places: Places;
  value: PlaceFilter;
  onChange: (v: PlaceFilter) => void;
  community?: boolean;
}) {
  const communities = useCommunities(community ? value.parishId : undefined);
  return (
    <>
      {places.manyPresbyteries && (
        <SearchSelect
          aria-label={t("common.presbytery")}
          value={value.presbyteryId}
          onChange={(presbyteryId) => onChange({ presbyteryId, parishId: "", communityId: "" })}
          options={places.presbyteryOptions}
          emptyLabel={t("list.allPresbyteries")}
          className="md:w-52"
        />
      )}
      {places.manyParishes && (
        <SearchSelect
          aria-label={t("common.parish")}
          value={value.parishId}
          onChange={(parishId) =>
            onChange({ presbyteryId: value.presbyteryId || places.presbyteryOf(parishId), parishId, communityId: "" })
          }
          options={places.parishOptions(value.presbyteryId)}
          emptyLabel={t("common.allParishes")}
          className="md:w-52"
        />
      )}
      {community && value.parishId && communities.length > 0 && (
        <SearchSelect
          aria-label={t("common.community")}
          value={value.communityId ?? ""}
          onChange={(communityId) => onChange({ ...value, communityId })}
          options={communities}
          emptyLabel={t("list.allCommunities")}
          className="md:w-52"
        />
      )}
    </>
  );
}

/**
 * Presbytery → parish (→ community) fields for a form. The presbytery only narrows
 * the parish list; what is saved is the parish (and community).
 */
export function PlaceFields({
  places,
  presbyteryId,
  parishId,
  communityId,
  onChange,
  community = false,
  parishRequired = true,
  parishLabel,
  parishEmpty,
}: {
  places: Places;
  presbyteryId: string;
  parishId: string;
  communityId?: string;
  onChange: (v: PlaceFilter) => void;
  community?: boolean;
  parishRequired?: boolean;
  parishLabel?: string;
  /** Label of the "no parish" choice, when a parish is optional. */
  parishEmpty?: string;
}) {
  const communities = useCommunities(community ? parishId : undefined);
  const parishField = (
    <Field label={parishLabel ?? t("common.parish")} required={parishRequired}>
      <SearchSelect
        value={parishId}
        onChange={(id) => onChange({ presbyteryId: presbyteryId || places.presbyteryOf(id), parishId: id, communityId: "" })}
        options={places.parishOptions(presbyteryId)}
        emptyLabel={parishRequired ? undefined : parishEmpty ?? t("picker.none")}
        placeholder={t("common.chooseAParish")}
      />
    </Field>
  );
  return (
    <>
      {places.manyPresbyteries ? (
        <FieldRow>
          <Field label={t("common.presbytery")} hint={t("picker.narrowsParishes")}>
            <SearchSelect
              value={presbyteryId}
              onChange={(id) => onChange({ presbyteryId: id, parishId: places.presbyteryOf(parishId) === id ? parishId : "", communityId: "" })}
              options={places.presbyteryOptions}
              emptyLabel={t("list.allPresbyteries")}
            />
          </Field>
          {parishField}
        </FieldRow>
      ) : (
        parishField
      )}
      {community && (
        <Field label={t("common.community")}>
          <SearchSelect
            value={communityId ?? ""}
            onChange={(id) => onChange({ presbyteryId, parishId, communityId: id })}
            options={communities}
            emptyLabel={t("members.noCommunity")}
            disabled={!parishId}
            placeholder={parishId ? t("members.chooseACommunity") : t("picker.chooseParishFirst")}
          />
        </Field>
      )}
    </>
  );
}
