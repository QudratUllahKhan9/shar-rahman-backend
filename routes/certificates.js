const express = require('express');
const QRCode = require('qrcode');
const Certificate = require('../models/Certificate');
const certIds = require('../utils/certIds');

const router = express.Router();

function fmt(d) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function verifyBaseUrl() {
  return process.env.VERIFY_BASE_URL || process.env.APP_URL || '';
}

// Har certificate ka apna URL — bas number, koi c/page param nahi.
function qrFor(id) {
  const url = `${verifyBaseUrl()}/Certificates/VerifyECertifictae?id=${encodeURIComponent(id)}`;
  return QRCode.toBuffer(url, { width: 512, margin: 1 })
    .then((buf) => `data:image/png;base64,${buf.toString('base64')}`);
}

// Ek scan = ek certificate.
function verifyPayload(cert, rawId) {
  const ids = certIds.idsOf(cert);
  const kind = certIds.kindForId(cert, rawId);
  const single = certIds.certificateFor(cert, kind);
  return {
    success: true,
    // is URL (id) ka certificate
    id: single.eCertificateID,
    kind,
    certificate: single,
    certificates: [single],
    // record ke dono numbers (dashboard ke liye)
    ids,
    // flat legacy fields
    holderName: cert.holderName,
    courseName: cert.courseName,
    trainingCenter: cert.trainingCenter,
    validFrom: cert.validFrom,
    expiryDate: cert.expiryDate,
    status: cert.status,
    eCertificateID: ids.id1,
    eCertificateID2: ids.id2,
    registrationId: cert.registrationId || '',
    courseRed1: cert.courseRed1 || '',
    courseRed2: cert.courseRed2 || '',
    courseBlue: cert.courseBlue || '',
    courseYellow: cert.courseYellow || '',
    qrUrl: cert.qrUrl || '',
    pdfUrl: cert.pdfUrl || '',
  };
}

async function findRecord(id) {
  const raw = String(id || '').trim();
  if (!raw) return null;
  if (/^[0-9a-fA-F]{24}$/.test(raw)) {
    const byOid = await Certificate.findById(raw);
    if (byOid) return byOid;
  }
  return Certificate.findOne(certIds.queryForId(raw));
}

async function usedNumbers() {
  const docs = await Certificate.find(
    {},
    { eCertificateID: 1, eCertificateID2: 1, eCertificateIDBls: 1, eCertificateIDHsfa: 1 }
  ).lean();
  return certIds.usedNumbersFrom(docs);
}

// GET /api/certificates/next-id — form ke liye agle do numbers (90901, 90902)
router.get('/next-id', async (req, res) => {
  try {
    const used = await usedNumbers();
    res.json(certIds.allocateIds(used, req.query.start));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/certificates/verify/:id — public, ek number = ek certificate
router.get('/verify/:id', async (req, res) => {
  try {
    const cert = await findRecord(req.params.id);
    if (!cert) return res.status(404).json({ success: false, error: 'Certificate not found' });
    res.json(verifyPayload(cert, req.params.id));
  } catch {
    res.status(404).json({ success: false, error: 'Certificate not found' });
  }
});

// POST /api/certificates — ek person = DO certificates, DO alag numbers.
// Number na do to server khud agle do free number de deta hai (90901, 90902).
router.post('/', async (req, res) => {
  try {
    const {
      holderName, courseName, trainingCenter,
      validFrom, expiryDate, status,
      registrationId = '',
      courseRed1 = '', courseRed2 = '', courseBlue = '', courseYellow = '',
      template = 'sha_original',
    } = req.body;

    const wanted1 = certIds.cleanId(req.body.eCertificateID || req.body.eCertificateID1 || '');
    const wanted2 = certIds.cleanId(req.body.eCertificateID2 || '');

    if (!holderName || !courseName || !trainingCenter || !validFrom || !expiryDate) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (wanted1 && wanted2 && wanted1.toLowerCase() === wanted2.toLowerCase()) {
      return res.status(400).json({ error: 'Dono certificate ke eCertificate ID alag hone chahiye' });
    }

    const used = await usedNumbers();
    const auto = certIds.allocateIds(used, wanted1 || undefined);
    const id1 = wanted1 || auto.id1;
    const id2 = wanted2 || (wanted2 === '' ? (wanted1 ? auto.id2 : auto.id2) : auto.id2);

    if (id1 === id2) {
      return res.status(409).json({ error: 'eCertificate ID already used — doosra number do' });
    }

    const clash = await Certificate.findOne({
      $or: [
        { eCertificateID: id1 }, { eCertificateID2: id1 },
        { eCertificateID: id2 }, { eCertificateID2: id2 },
        { eCertificateIDBls: id1 }, { eCertificateIDHsfa: id2 },
      ],
    });
    if (clash && (!wanted1 || !wanted2)) {
      // auto number race me clash — dobara allocate
      const retry = certIds.allocateIds(await usedNumbers(), undefined);
      return res.status(201).json(await createWith(retry.id1, retry.id2, req.body));
    }
    if (clash) return res.status(409).json({ error: `eCertificate ID ${wanted1} ya ${wanted2} pehle se maujood hai` });

    const doc = await Certificate.create({
      holderName, courseName, trainingCenter, registrationId,
      courseRed1, courseRed2, courseBlue, courseYellow,
      validFrom, expiryDate, status: status || 'Active',
      eCertificateID: id1,
      eCertificateID2: id2,
      eCertificateIDBls: '',
      eCertificateIDHsfa: '',
      template,
    });

    doc.qrUrl = await qrFor(id1);
    await doc.save();

    res.status(201).json({
      ...doc.toObject(),
      ids: { id1, id2 },
      certificates: certIds.certificatesOf(doc),
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ error: 'eCertificate ID pehle se maujood hai' });
    }
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

async function createWith(id1, id2, body) {
  const doc = await Certificate.create({
    holderName: body.holderName,
    courseName: body.courseName,
    trainingCenter: body.trainingCenter,
    registrationId: body.registrationId || '',
    courseRed1: body.courseRed1 || '',
    courseRed2: body.courseRed2 || '',
    courseBlue: body.courseBlue || '',
    courseYellow: body.courseYellow || '',
    validFrom: body.validFrom,
    expiryDate: body.expiryDate,
    status: body.status || 'Active',
    eCertificateID: id1,
    eCertificateID2: id2,
    template: body.template || 'sha_original',
  });
  doc.qrUrl = await qrFor(id1);
  await doc.save();
  return { ...doc.toObject(), ids: { id1, id2 }, certificates: certIds.certificatesOf(doc) };
}

// GET all
router.get('/', async (req, res) => {
  const certs = await Certificate.find().sort({ createdAt: -1 });
  res.json(certs);
});

// GET one — accepts Mongo _id or any of the two numbers
router.get('/:id', async (req, res) => {
  try {
    const cert = await findRecord(req.params.id);
    if (!cert) return res.status(404).json({ error: 'Not found' });
    res.json(verifyPayload(cert, req.params.id));
  } catch {
    res.status(404).json({ error: 'Not found' });
  }
});

// PUT — update editable fields (design never changes)
router.put('/:id', async (req, res) => {
  const allowed = [
    'holderName', 'courseName', 'trainingCenter', 'registrationId',
    'courseRed1', 'courseRed2', 'courseBlue', 'courseYellow',
    'eCertificateID2', 'template',
    'validFrom', 'expiryDate', 'status',
  ];
  const updates = {};
  allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
  if (updates.eCertificateID2 !== undefined) updates.eCertificateID2 = certIds.cleanId(updates.eCertificateID2);
  if (req.body.eCertificateID !== undefined) {
    updates.eCertificateID = certIds.cleanId(req.body.eCertificateID);
  }
  if (updates.eCertificateID && updates.eCertificateID2 &&
      updates.eCertificateID === updates.eCertificateID2) {
    return res.status(400).json({ error: 'Dono certificate ke eCertificate ID alag hone chahiye' });
  }
  try {
    const cert = await Certificate.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!cert) return res.status(404).json({ error: 'Not found' });
    res.json({ ...cert.toObject(), ids: certIds.idsOf(cert), certificates: certIds.certificatesOf(cert) });
  } catch (err) {
    if (err && err.code === 11000) return res.status(409).json({ error: 'eCertificate ID already used' });
    res.status(500).json({ error: err.message });
  }
});

// DELETE
router.delete('/:id', async (req, res) => {
  const cert = await Certificate.findByIdAndDelete(req.params.id);
  if (!cert) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

module.exports = router;
