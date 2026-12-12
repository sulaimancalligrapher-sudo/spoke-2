import { RegistrationSubmissionRecord, StudentRegistrant } from '../types';
import { normalizeDigits } from './googleSheets';

export type SimilarityMatchReason = 'phone' | 'email' | 'social' | 'name';

export const SIMILARITY_REASON_LABELS: Record<SimilarityMatchReason, string> = {
  phone: 'تطابق رقم الهاتف / واتساب',
  email: 'تطابق البريد الإلكتروني',
  social: 'تطابق معرف تيليغرام / لاين / تواصل',
  name: 'تشابه الاسم الكامل',
};

export interface SimilarityMatchItem {
  targetKind: 'submission' | 'registrant';
  targetId: string;
  targetName: string;
  targetDate?: string;
  reasons: SimilarityMatchReason[];
  reasonLabels: string[];
  matchedValue?: string;
  pairKey: string;
  clusterKeys: string[];
}

export interface DuplicateClusterMember {
  kind: 'registrant' | 'submission';
  id: string;
  name: string;
  status?: string;
  createdAt?: string;
  programLabel?: string;
  phone?: string;
  email?: string;
  social?: string;
}

export interface DuplicateEntityCluster {
  key: string;
  matchType: SimilarityMatchReason;
  matchTypeLabel: string;
  normalizedValue: string;
  displayValue: string;
  dismissKey: string;
  members: DuplicateClusterMember[];
  isDismissed: boolean;
}

export function normalizePhoneForMatch(raw?: string): string {
  const digits = normalizeDigits(String(raw || '')).replace(/\D+/g, '');
  if (digits.length < 7) return '';
  // Normalize common Thailand prefixes: +66 / 66XXXXXXXXX -> 0XXXXXXXXX
  if (digits.startsWith('66') && digits.length >= 10 && digits.length <= 12) {
    return '0' + digits.slice(2);
  }
  if (digits.startsWith('0066') && digits.length >= 12) {
    return '0' + digits.slice(4);
  }
  // If international 00 prefix (non-local), strip leading 00
  if (digits.startsWith('00') && digits.length > 10) {
    return digits.slice(2);
  }
  return digits;
}

export function normalizeEmailForMatch(raw?: string): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean || !clean.includes('@') || !clean.includes('.')) return '';
  return clean;
}

export function normalizeSocialForMatch(raw?: string): string {
  let clean = String(raw || '').trim().toLowerCase();
  if (!clean) return '';
  clean = clean
    .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me|line\.me\/ti\/p\/~?|line\.me|wa\.me)\/?/i, '')
    .replace(/^@+/, '')
    .replace(/[/?#].*$/, '')
    .trim();
  if (clean.length < 3) return '';
  if (/^\d+$/.test(clean) && clean.length >= 7) return ''; // avoid confusing pure phone numbers with handles
  return clean;
}

export function normalizeNameForMatch(raw?: string): string {
  const clean = String(raw || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  // Require meaningful length so single short first names don't flood alerts
  const words = clean.split(' ').filter(Boolean);
  if (words.length >= 2 && clean.length >= 6) return clean;
  if (clean.length >= 10) return clean;
  return '';
}

export function makeSimilarityPairKey(idA: string, idB: string): string {
  const a = normalizeDigits(String(idA || '')).trim().toLowerCase();
  const b = normalizeDigits(String(idB || '')).trim().toLowerCase();
  if (!a || !b) return '';
  return `pair::${[a, b].sort().join('__')}`;
}

export function makeClusterDismissKey(
  matchType: SimilarityMatchReason,
  normalizedValue: string
): string {
  return `cluster::${matchType}::${normalizedValue}`;
}

export interface ExtractedContactTokens {
  phones: { norm: string; raw: string }[];
  emails: { norm: string; raw: string }[];
  socials: { norm: string; raw: string }[];
  nameNorm: string;
}

export function extractSubmissionContacts(sub: RegistrationSubmissionRecord): ExtractedContactTokens {
  const phonesMap = new Map<string, string>();
  const emailsMap = new Map<string, string>();
  const socialsMap = new Map<string, string>();

  const pushPhone = (raw?: string) => {
    const n = normalizePhoneForMatch(raw);
    if (n && !phonesMap.has(n)) phonesMap.set(n, String(raw || '').trim());
  };
  const pushEmail = (raw?: string) => {
    const n = normalizeEmailForMatch(raw);
    if (n && !emailsMap.has(n)) emailsMap.set(n, String(raw || '').trim());
  };
  const pushSocial = (raw?: string) => {
    const n = normalizeSocialForMatch(raw);
    if (n && !socialsMap.has(n)) socialsMap.set(n, String(raw || '').trim());
  };

  pushPhone(sub.phone);
  pushEmail(sub.email);
  pushSocial(sub.telegramUsername);

  if (sub.answers && typeof sub.answers === 'object') {
    for (const [k, valRaw] of Object.entries(sub.answers)) {
      const val = String(valRaw || '').trim();
      if (!val || /^https?:\/\/drive\.google\.com/i.test(val)) continue;
      const kLower = k.toLowerCase();

      if (
        kLower.includes('هاتف') ||
        kLower.includes('جوال') ||
        kLower.includes('رقم') ||
        kLower.includes('واتس') ||
        kLower.includes('phone') ||
        kLower.includes('whatsapp') ||
        kLower.includes('tel')
      ) {
        pushPhone(val);
      }

      if (val.includes('@') && val.includes('.') && !val.includes(' ')) {
        pushEmail(val);
      } else if (
        kLower.includes('بريد') ||
        kLower.includes('إيميل') ||
        kLower.includes('ايميل') ||
        kLower.includes('email')
      ) {
        pushEmail(val);
      }

      if (
        kLower.includes('تيليغرام') ||
        kLower.includes('تليجرام') ||
        kLower.includes('لاين') ||
        kLower.includes('تواصل') ||
        kLower.includes('telegram') ||
        kLower.includes('line') ||
        kLower.includes('social') ||
        kLower.includes('معرف')
      ) {
        pushSocial(val);
      }
    }
  }

  return {
    phones: Array.from(phonesMap.entries()).map(([norm, raw]) => ({ norm, raw })),
    emails: Array.from(emailsMap.entries()).map(([norm, raw]) => ({ norm, raw })),
    socials: Array.from(socialsMap.entries()).map(([norm, raw]) => ({ norm, raw })),
    nameNorm: normalizeNameForMatch(sub.studentName),
  };
}

export function buildDuplicateClusters(
  submissions: RegistrationSubmissionRecord[],
  registrants: StudentRegistrant[],
  dismissedKeys: string[] = []
): DuplicateEntityCluster[] {
  const dismissedSet = new Set(dismissedKeys.map((k) => String(k || '').trim()).filter(Boolean));

  // Deduplicate person records across registrants + submissions keyed cleanly
  // Note: If a submission shares the exact same registrationId as an ID registrant,
  // merge their contact metadata so we don't falsely treat the same single person's
  // submission row and ID row as two "different" duplicate people!
  const entitiesByCanonicalId = new Map<
    string,
    {
      member: DuplicateClusterMember;
      tokens: ExtractedContactTokens;
    }
  >();

  for (const reg of registrants) {
    const cid = normalizeDigits(reg.id).trim();
    if (!cid) continue;
    const emails = normalizeEmailForMatch(reg.email)
      ? [{ norm: normalizeEmailForMatch(reg.email), raw: String(reg.email || '').trim() }]
      : [];
    entitiesByCanonicalId.set(cid, {
      member: {
        kind: 'registrant',
        id: reg.id,
        name: reg.name,
        status: reg.status,
        programLabel: reg.programId,
        email: reg.email,
      },
      tokens: {
        phones: [],
        emails,
        socials: [],
        nameNorm: normalizeNameForMatch(reg.name),
      },
    });
  }

  submissions.forEach((sub, idx) => {
    const cid = normalizeDigits(sub.registrationId).trim() || `sub_row_${sub.rowIndex || idx}`;
    const subTokens = extractSubmissionContacts(sub);
    const existing = entitiesByCanonicalId.get(cid);
    if (existing) {
      // Enrich the registrant record with submission contact fields (phone/social/email/createdAt)
      const pMap = new Map(existing.tokens.phones.map((p) => [p.norm, p.raw]));
      subTokens.phones.forEach((p) => {
        if (!pMap.has(p.norm)) pMap.set(p.norm, p.raw);
      });
      const eMap = new Map(existing.tokens.emails.map((e) => [e.norm, e.raw]));
      subTokens.emails.forEach((e) => {
        if (!eMap.has(e.norm)) eMap.set(e.norm, e.raw);
      });
      const sMap = new Map(existing.tokens.socials.map((s) => [s.norm, s.raw]));
      subTokens.socials.forEach((s) => {
        if (!sMap.has(s.norm)) sMap.set(s.norm, s.raw);
      });
      existing.tokens = {
        phones: Array.from(pMap.entries()).map(([norm, raw]) => ({ norm, raw })),
        emails: Array.from(eMap.entries()).map(([norm, raw]) => ({ norm, raw })),
        socials: Array.from(sMap.entries()).map(([norm, raw]) => ({ norm, raw })),
        nameNorm: existing.tokens.nameNorm || subTokens.nameNorm,
      };
      if (!existing.member.phone && sub.phone) existing.member.phone = sub.phone;
      if (!existing.member.email && sub.email) existing.member.email = sub.email;
      if (!existing.member.social && sub.telegramUsername) existing.member.social = sub.telegramUsername;
      if (!existing.member.createdAt && sub.submittedAt) existing.member.createdAt = sub.submittedAt;
    } else {
      entitiesByCanonicalId.set(cid, {
        member: {
          kind: 'submission',
          id: sub.registrationId || cid,
          name: sub.studentName,
          status: sub.status || sub.stage,
          createdAt: sub.submittedAt,
          programLabel: sub.programName || sub.programId,
          phone: sub.phone || subTokens.phones[0]?.raw,
          email: sub.email || subTokens.emails[0]?.raw,
          social: sub.telegramUsername || subTokens.socials[0]?.raw,
        },
        tokens: subTokens,
      });
    }
  });

  const bucketMap = new Map<
    string,
    {
      matchType: SimilarityMatchReason;
      normVal: string;
      displayVal: string;
      members: Map<string, DuplicateClusterMember>;
    }
  >();

  const addToBucket = (
    matchType: SimilarityMatchReason,
    normVal: string,
    displayVal: string,
    entityKey: string,
    member: DuplicateClusterMember
  ) => {
    if (!normVal) return;
    const key = `${matchType}::${normVal}`;
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = {
        matchType,
        normVal,
        displayVal: displayVal || normVal,
        members: new Map(),
      };
      bucketMap.set(key, bucket);
    }
    bucket.members.set(entityKey, member);
  };

  for (const [entityKey, entry] of entitiesByCanonicalId.entries()) {
    entry.tokens.phones.forEach((p) =>
      addToBucket('phone', p.norm, p.raw, entityKey, entry.member)
    );
    entry.tokens.emails.forEach((e) =>
      addToBucket('email', e.norm, e.raw, entityKey, entry.member)
    );
    entry.tokens.socials.forEach((s) =>
      addToBucket('social', s.norm, s.raw, entityKey, entry.member)
    );
    if (entry.tokens.nameNorm) {
      addToBucket('name', entry.tokens.nameNorm, entry.member.name, entityKey, entry.member);
    }
  }

  const clusters: DuplicateEntityCluster[] = [];
  for (const [key, bucket] of bucketMap.entries()) {
    if (bucket.members.size < 2) continue;
    const membersArr = Array.from(bucket.members.values());
    const dismissKey = makeClusterDismissKey(bucket.matchType, bucket.normVal);
    // Check if either cluster key or all pairwise keys are dismissed
    let isDismissed = dismissedSet.has(dismissKey);
    if (!isDismissed && membersArr.length === 2) {
      const pk = makeSimilarityPairKey(membersArr[0].id, membersArr[1].id);
      if (pk && dismissedSet.has(pk)) isDismissed = true;
    }
    clusters.push({
      key,
      matchType: bucket.matchType,
      matchTypeLabel: SIMILARITY_REASON_LABELS[bucket.matchType],
      normalizedValue: bucket.normVal,
      displayValue: bucket.displayVal,
      dismissKey,
      members: membersArr,
      isDismissed,
    });
  }

  const priorityOrder: Record<SimilarityMatchReason, number> = {
    phone: 1,
    email: 2,
    social: 3,
    name: 4,
  };
  clusters.sort((a, b) => {
    if (a.isDismissed !== b.isDismissed) return a.isDismissed ? 1 : -1;
    if (priorityOrder[a.matchType] !== priorityOrder[b.matchType]) {
      return priorityOrder[a.matchType] - priorityOrder[b.matchType];
    }
    return b.members.length - a.members.length;
  });

  return clusters;
}

export function getSubmissionKeyForSimilarity(sub: RegistrationSubmissionRecord, idx = 0): string {
  return `${normalizeDigits(sub.registrationId) || 'row'}::${sub.rowIndex || idx}`;
}

export function findSubmissionSimilarityMap(
  submissions: RegistrationSubmissionRecord[],
  registrants: StudentRegistrant[],
  dismissedKeys: string[] = []
): Map<string, SimilarityMatchItem[]> {
  const dismissedSet = new Set(dismissedKeys.map((k) => String(k || '').trim()).filter(Boolean));
  const result = new Map<string, SimilarityMatchItem[]>();

  const subTokensList = submissions.map((s, idx) => ({
    sub: s,
    subKey: getSubmissionKeyForSimilarity(s, idx),
    normId: normalizeDigits(s.registrationId).trim(),
    tokens: extractSubmissionContacts(s),
  }));

  const regTokensList = registrants.map((r) => ({
    reg: r,
    normId: normalizeDigits(r.id).trim(),
    emailNorm: normalizeEmailForMatch(r.email),
    nameNorm: normalizeNameForMatch(r.name),
  }));

  for (const item of subTokensList) {
    const matchesByTargetId = new Map<string, SimilarityMatchItem>();

    const recordMatch = (
      targetKind: 'submission' | 'registrant',
      targetId: string,
      targetName: string,
      targetDate: string | undefined,
      reason: SimilarityMatchReason,
      normVal: string,
      rawVal: string
    ) => {
      const targetNormId = normalizeDigits(targetId).trim();
      if (item.normId && targetNormId && item.normId === targetNormId) return;
      const pairKey = makeSimilarityPairKey(item.normId || item.subKey, targetNormId || targetId);
      const clusterKey = makeClusterDismissKey(reason, normVal);
      if ((pairKey && dismissedSet.has(pairKey)) || dismissedSet.has(clusterKey)) {
        return;
      }
      const key = `${targetKind}::${targetNormId || targetId}`;
      const existing = matchesByTargetId.get(key);
      if (existing) {
        if (!existing.reasons.includes(reason)) {
          existing.reasons.push(reason);
          existing.reasonLabels.push(SIMILARITY_REASON_LABELS[reason]);
        }
        if (!existing.clusterKeys.includes(clusterKey)) {
          existing.clusterKeys.push(clusterKey);
        }
      } else {
        matchesByTargetId.set(key, {
          targetKind,
          targetId,
          targetName,
          targetDate,
          reasons: [reason],
          reasonLabels: [SIMILARITY_REASON_LABELS[reason]],
          matchedValue: rawVal,
          pairKey,
          clusterKeys: [clusterKey],
        });
      }
    };

    for (const other of subTokensList) {
      if (other.subKey === item.subKey) continue;
      if (item.normId && other.normId && item.normId === other.normId) continue;

      for (const p of item.tokens.phones) {
        if (other.tokens.phones.some((op) => op.norm === p.norm)) {
          recordMatch(
            'submission',
            other.sub.registrationId || other.subKey,
            other.sub.studentName,
            other.sub.submittedAt,
            'phone',
            p.norm,
            p.raw
          );
        }
      }
      for (const e of item.tokens.emails) {
        if (other.tokens.emails.some((oe) => oe.norm === e.norm)) {
          recordMatch(
            'submission',
            other.sub.registrationId || other.subKey,
            other.sub.studentName,
            other.sub.submittedAt,
            'email',
            e.norm,
            e.raw
          );
        }
      }
      for (const s of item.tokens.socials) {
        if (other.tokens.socials.some((os) => os.norm === s.norm)) {
          recordMatch(
            'submission',
            other.sub.registrationId || other.subKey,
            other.sub.studentName,
            other.sub.submittedAt,
            'social',
            s.norm,
            s.raw
          );
        }
      }
      if (item.tokens.nameNorm && other.tokens.nameNorm === item.tokens.nameNorm) {
        recordMatch(
          'submission',
          other.sub.registrationId || other.subKey,
          other.sub.studentName,
          other.sub.submittedAt,
          'name',
          item.tokens.nameNorm,
          item.sub.studentName
        );
      }
    }

    for (const rItem of regTokensList) {
      if (item.normId && rItem.normId && item.normId === rItem.normId) continue;
      const alreadyMatchedSub = rItem.normId
        ? matchesByTargetId.has(`submission::${rItem.normId}`)
        : false;
      if (alreadyMatchedSub) continue;

      if (rItem.emailNorm && item.tokens.emails.some((e) => e.norm === rItem.emailNorm)) {
        recordMatch(
          'registrant',
          rItem.reg.id,
          rItem.reg.name,
          undefined,
          'email',
          rItem.emailNorm,
          rItem.reg.email || rItem.emailNorm
        );
      }
      if (item.tokens.nameNorm && rItem.nameNorm && rItem.nameNorm === item.tokens.nameNorm) {
        recordMatch(
          'registrant',
          rItem.reg.id,
          rItem.reg.name,
          undefined,
          'name',
          item.tokens.nameNorm,
          rItem.reg.name
        );
      }
    }

    const list = Array.from(matchesByTargetId.values());
    if (list.length > 0) {
      result.set(item.subKey, list);
    }
  }

  return result;
}
