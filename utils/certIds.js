// One person record = TWO course certificates, each with its OWN eCertificate ID.
//
//   base 123  ->  123-HSFA  (SHA HSFA CPR AED COURSE)  red cert #2 + yellow card
//                 123-BLS   (SHA BLS PROVIDER)         red cert #1 + blue card
//
// Both share the same holder data. Old records that carry only a single
// eCertificateID keep working: the two IDs are derived from it.

const SUFFIX = { bls: '-BLS', hsfa: '-HSFA' };
const KIND_FIELD = { bls: 'eCertificateIDBls', hsfa: 'eCertificateIDHsfa' };

const DEFAULT_COURSE = {
  bls: 'SHA BLS PROVIDER',
  hsfa: 'SHA HSFA CPR AED COURSE',
};

const DOCUMENTS = {
  bls: ['Certificate (Red)', 'BLS Provider Card (Blue)'],
  hsfa: ['Certificate (Red) — 2nd', 'Heartsaver First Aid Card (Yellow)'],
};

const LABEL = {
  bls: 'SHA BLS Provider',
  hsfa: 'SHA HSFA CPR AED COURSE',
};

function cleanBaseId(v) {
  return String(v || '').trim().replace(/-(BLS|HSFA)$/i, '');
}

function kindOfId(v) {
  const s = String(v || '').trim();
  if (/-HSFA$/i.test(s)) return 'hsfa';
  if (/-BLS$/i.test(s)) return 'bls';
  return '';
}

function idsOf(record = {}) {
  const base = cleanBaseId(record.eCertificateID);
  const derive = (kind) => (base ? base + SUFFIX[kind] : '');
  return {
    base,
    hsfa: String(record.eCertificateIDHsfa || '').trim() || derive('hsfa'),
    bls: String(record.eCertificateIDBls || '').trim() || derive('bls'),
  };
}

function idForKind(record, kind) {
  return idsOf(record)[kind] || '';
}

function courseForKind(record = {}, kind = 'bls') {
  if (kind === 'hsfa') {
    return String(record.courseRed2 || '').trim() || DEFAULT_COURSE.hsfa;
  }
  return String(record.courseRed1 || record.courseName || '').trim() || DEFAULT_COURSE.bls;
}

// Same holder data, two certificates.
function certificatesOf(record = {}) {
  const ids = idsOf(record);
  const common = {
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

  return ['hsfa', 'bls']
    .filter((kind) => ids[kind])
    .map((kind) => ({
      ...common,
      kind,
      label: LABEL[kind],
      eCertificateID: ids[kind],
      courseName: courseForKind(record, kind),
      documents: DOCUMENTS[kind],
      baseId: ids.base,
    }));
}

// A URL id (123 | 123-HSFA | 123-BLS) -> mongo query for the record.
function queryForId(raw) {
  const id = String(raw || '').trim();
  const kind = kindOfId(id);
  if (kind) {
    return {
      $or: [
        { [KIND_FIELD[kind]]: id },
        { eCertificateID: cleanBaseId(id) },
      ],
    };
  }
  return {
    $or: [
      { eCertificateID: id || null },
      { eCertificateIDBls: String(id || '') + SUFFIX.bls },
      { eCertificateIDHsfa: String(id || '') + SUFFIX.hsfa },
    ],
  };
}

module.exports = {
  SUFFIX,
  DEFAULT_COURSE,
  DOCUMENTS,
  LABEL,
  cleanBaseId,
  kindOfId,
  idsOf,
  idForKind,
  courseForKind,
  certificatesOf,
  queryForId,
};
