# Church terms in English, French and Kinyarwanda

This list is for review by the Église Presbytérienne au Rwanda (EPR).

The system shows every screen, message, email, export and certificate in English, French or Kinyarwanda. Each text was translated by its meaning, not word for word. The church terms below appear in many places, so a correction here changes the wording across the whole system.

**Please check the Kinyarwanda column first.** Some terms are used differently from one church to another. Mark each term that is wrong or not the one EPR uses, and write the term EPR prefers.

## Church and structure

| English | French | Kinyarwanda (to confirm) | Notes |
|---|---|---|---|
| Presbyterian Church in Rwanda | Église Presbytérienne au Rwanda | Itorero Peresibiteriyeni mu Rwanda | Full name, used on certificates |
| General Synod | Synode général | Sinodi Nkuru | Highest governing body |
| presbytery / presbyteries | presbytère / presbytères | ururembo / indembo | Regional level. Does EPR say *ururembo* or *peresibiteri*? |
| parish / parishes | paroisse / paroisses | paruwasi | |
| community / communities | communauté / communautés | itorero ry’ibanze / amatorero y’ibanze | Local congregation under a parish. Does EPR use *itorero ry’ibanze*, *umuryango remezo* or another term? |
| member / members | membre / membres | umukirisitu / abakirisitu | |
| Church President | Président de l’Église | Perezida w’Itorero | Leads the General Synod; legal representative. Does EPR say *Umuvugizi w’Itorero*? |

## Ministers

| English | French | Kinyarwanda (to confirm) | Notes |
|---|---|---|---|
| clergy / ministers | clergé / ministres du culte | abakozi b’Imana | |
| Bishop | Évêque | Umwepiskopi | Does EPR use this title? |
| Reverend | Révérend | Reverandi | |
| Pastor | Pasteur | Pasiteri | |
| Deacon | Diacre | Umudiyakoni | |
| Evangelist | Évangéliste | Umuvugabutumwa | |
| Chaplain | Aumônier | Pasiteri w’ikigo | Pastor serving a school, hospital or other institution |

## Sacraments and church acts

| English | French | Kinyarwanda (to confirm) | Notes |
|---|---|---|---|
| sacraments | sacrements | amasakaramentu | |
| Baptism | Baptême | Umubatizo | |
| Confirmation | Confirmation | Gukomezwa | |
| Holy Communion | Sainte Cène | Igaburo Ryera | |
| Church marriage | Mariage religieux | Gusezerana mu rusengero | Certificates use *gushyingirwa* for the marriage itself |
| Funeral | Funérailles | Gushyingura | |
| godparents | parrain / marraine | ababyeyi b’umubatizo | Baptism certificate |
| witnesses | témoins | abahamya | Marriage certificate |

## Money

| English | French | Kinyarwanda (to confirm) | Notes |
|---|---|---|---|
| offerings and contributions | offrandes et contributions | amaturo n’imisanzu | Menu title |
| tithe | dîme | icyacumi | |
| offering | offrande | ituro | |
| thanksgiving offering | offrande d’action de grâce | ituro ry’ishimwe | |
| expenses | dépenses | ibyakoreshejwe | |
| Rwandan franc | franc rwandais | amafaranga y’u Rwanda | Shown as RWF (en), FRW (fr), Frw (rw) |

## Activities

| English | French | Kinyarwanda (to confirm) | Notes |
|---|---|---|---|
| event / events | activité / activités | igikorwa / ibikorwa | |
| worship service | culte | iteraniro ryo kuramya | |
| prayer meeting | réunion de prière | iteraniro ry’amasengesho | |
| Bible study | étude biblique | kwiga Bibiliya | |

## Where the terms are kept

| Part of the system | File |
|---|---|
| API messages, emails, exports | `epr-backend/src/common/i18n/` (`glossary.ts`, `messages.ts`, `fields.ts`, `enums.ts`) |
| Certificates (PDF) | `epr-backend/src/sacraments/certificate.ts` |
| Screens | `epr-frontend/lib/i18n/messages/{en,fr,rw}.ts` and `epr-frontend/lib/i18n/enums.ts` |

After a change, run `node scripts/check-i18n.js` in the backend and `npx tsc --noEmit` in the frontend. Both fail if a text is missing in one of the three languages.
