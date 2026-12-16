// TWO certificates, TWO plain eCertificate IDs — har copy ka apna number.
//
//   90901 = page 1 red certificate (SHA BLS PROVIDER)        + page 3 blue BLS card
//   90902 = page 2 red certificate (SHA HSFA CPR AED COURSE) + page 4 yellow card
//
// Har number ka apna verify URL:
//   .../VerifyECertifictae?id=90901
//   .../VerifyECertifictae?id=90902
//
// Koi suffix (-BLS / -HSFA) nahi, koi ?c= counter nahi.

const FIELD_OF_KIND = { id1: 'eCertificateID', id2: 'eCertificateID2' };
const PAGE_KIND = { red1: 'id1', red2: 'id2', blue: 'id1', yellow: 'id2' };

const DEFAULT_COURSE = {
  id1: 'SHA BLS PROVIDER',
  id2: 'SHA HSFA CPR AED COURSE',
};

const DOCUMENTS = {
  id1: ['Certificate (Red)', 'BLS Provider Card (Blue)'],
  id2: ['Certificate (Red) — 2nd', 'Heartsaver First Aid Card (Yellow)'],
};

const LABEL = {
  id1: 'SHA BLS Provider',
  id2: 'SHA HSFA CPR AED COURSE',
};

// purane records ke "-BLS" / "-HSFA" ko hata deta hai
function cleanId(v) {
  return String(v || '').trim().replace(/-(BLS|HSFA)$/i, '');
}

// ek person ke do numbers
function idsOf(record = {}) {
  const id1 = cleanId(record.eCertificateID);
  const id2 = cleanId(record.eCertificateID2) || id1; // legacy single-ID record
  return { id1, id2 };
}

function idFor(record = {}, kind = 'id1') {
  const ids = idsOf(record);
  return kind === 'id2' ? ids.id2 : ids.id1;
}

// URL ka number kaunsa certificate hai?
function kindForId(record = {}, raw = '') {
  const ids = idsOf(record);
  const id = cleanId(raw);
  if (id && ids.id2 && id === ids.id2 && ids.id2 !== ids.id1) return 'id2';
  return 'id1';
}

function courseFor(record = {}, kind = 'id1') {
  if (kind === 'id2') return String(record.courseRed2 || '').trim() || DEFAULT_COURSE.id2;
  return String(record.courseRed1 || record.courseName || '').trim() || DEFAULT_COURSE.id1;
}

// Ek certificate ka poora verify payload.
function certificateFor(record = {}, kind = 'id1') {
  return {
    kind,
    label: LABEL[kind] || '',
    eCertificateID: idFor(record, kind),
    courseName: courseFor(record, kind),
    documents: DOCUMENTS[kind] || [],
    holderName: record.holderName || '',
    trainingCenter: record.trainingCenter || '',
    validFrom: record.validFrom,
    expiryDate: record.expiryDate,
    status: record.status || 'Active',
    registrationId: record.registrationId || '',
    courseRed1: record.courseRed1 || '',
    courseRed2: record.courseRed2 || '',
    courseBlue: record.courseBlue || '',
    courseYellow: record.courseYellow || '',
  };
}

// Dono certificates (admin/table ke liye).
function certificatesOf(record = {}) {
  const ids = idsOf(record);
  const kinds = [];
  if (ids.id1) kinds.push('id1');
  if (ids.id2 && ids.id2 !== ids.id1) kinds.push('id2');
  return kinds.map((k) => certificateFor(record, k));
}

// URL id -> mongo query. Naya field + purane field, sab tolerate karta hai.
function queryForId(raw) {
  const id = cleanId(raw);
  if (!id) return { eCertificateID: null };
  return {
    $or: [
      { eCertificateID: id },
      { eCertificateID2: id },
      { eCertificateIDBls: id },
      { eCertificateIDHsfa: id },
      { eCertificateIDBls: `${id}-BLS` },
      { eCertificateIDHsfa: `${id}-HSFA` },
    ],
  };
}

// Agla free number dene wala pure helper (DB ke bina test ho sakta hai).
//   used      = Set<number> already taken numbers
//   startFrom = user ne jo number diya (optional)
function allocateIds(used = new Set(), startFrom) {
  const taken = used instanceof Set ? used : new Set(used);
  const asNum = Number(startFrom);
  let n = (String(startFrom == null ? '' : startFrom).trim() !== '' && Number.isFinite(asNum))
    ? asNum
    : (taken.size ? Math.max(...taken) + 1 : 90901);

  const take = () => {
    while (taken.has(n)) n += 1;
    const v = String(n);
    taken.add(n);
    n += 1;
    return v;
  };
  return { id1: take(), id2: take() };
}

// record ke andar maujood numeric numbers (allocation ke liye)
function usedNumbersFrom(docs = []) {
  const set = new Set();
  for (const d of docs) {
    for (const f of ['eCertificateID', 'eCertificateID2', 'eCertificateIDBls', 'eCertificateIDHsfa']) {
      const v = cleanId(d && d[f]);
      if (/^\d+$/.test(v)) set.add(Number(v));
    }
  }
  return set;
}

module.exports = {
  FIELD_OF_KIND,
  PAGE_KIND,
  DEFAULT_COURSE,
  DOCUMENTS,
  LABEL,
  cleanId,
  idsOf,
  idFor,
  kindForId,
  courseFor,
  certificateFor,
  certificatesOf,
  queryForId,
  allocateIds,
  usedNumbersFrom,
};
