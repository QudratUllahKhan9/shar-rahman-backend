const express = require('express');
const QRCode = require('qrcode');
const Certificate = require('../models/Certificate');
const certIds = require('../utils/certIds');

const router = express.Router();

function fmt(d) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// full verify payload: the two certificates + flat legacy fields
function verifyPayload(cert) {
  const list = certIds.certificatesOf(cert);
  return {
    success: true,
    // 2 certificates, same holder data, each with its OWN eCertificate ID
    certificates: list,
    // flat fields kept so an older frontend still renders something
    holderName: cert.holderName,
    courseName: cert.courseName,
    trainingCenter: cert.trainingCenter,
    validFrom: cert.validFrom,
    expiryDate: cert.expiryDate,
    status: cert.status,
    eCertificateID: cert.eCertificateID,
    eCertificateIDHsfa: certIds.idsOf(cert).hsfa,
    eCertificateIDBls: certIds.idsOf(cert).bls,
    registrationId: cert.registrationId || '',
    courseRed1: cert.courseRed1 || '',
    courseRed2: cert.courseRed2 || '',
    courseBlue: cert.courseBlue || '',
    courseYellow: cert.courseYellow || '',
    qrUrl: cert.qrUrl || '',
    pdfUrl: cert.pdfUrl || '',
    certificate: list[0] || null,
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

// GET /api/certificates/verify/:id — public.
// Accepts 123 / 123-HSFA / 123-BLS and always answers with BOTH certificates.
router.get('/verify/:id', async (req, res) => {
  try {
    const cert = await findRecord(req.params.id);
    if (!cert) return res.status(404).json({ success: false, error: 'Certificate not found' });
    res.json(verifyPayload(cert));
  } catch {
    res.status(404).json({ success: false, error: 'Certificate not found' });
  }
});

// POST /api/certificates — create one person = 2 certificates
router.post('/', async (req, res) => {
  try {
    const {
      holderName, courseName, trainingCenter,
      validFrom, expiryDate, status, eCertificateID,
      eCertificateIDHsfa, eCertificateIDBls,
      registrationId = '',
      courseRed1 = '', courseRed2 = '', courseBlue = '', courseYellow = '',
      template = 'sha_original',
    } = req.body;

    if (!holderName || !courseName || !trainingCenter || !validFrom || !expiryDate || !eCertificateID) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const base = certIds.cleanBaseId(eCertificateID);
    const ids = certIds.idsOf({ eCertificateID: base, eCertificateIDHsfa, eCertificateIDBls });

    if (!ids.hsfa || !ids.bls) {
      return res.status(400).json({ error: 'Both eCertificate IDs (HSFA + BLS) are required' });
    }
    if (ids.hsfa.toLowerCase() === ids.bls.toLowerCase()) {
      return res.status(400).json({ error: 'HSFA and BLS eCertificate IDs must be different' });
    }

    const clash = await Certificate.findOne({
      $or: [
        { eCertificateID: base },
        { eCertificateIDHsfa: ids.hsfa },
        { eCertificateIDBls: ids.bls },
      ],
    });
    if (clash) {
      return res.status(409).json({ error: 'eCertificateID already exists' });
    }

    const doc = await Certificate.create({
      holderName, courseName, trainingCenter, registrationId,
      courseRed1, courseRed2, courseBlue, courseYellow,
      validFrom, expiryDate, status: status || 'Active',
      eCertificateID: base,
      eCertificateIDHsfa: ids.hsfa,
      eCertificateIDBls: ids.bls,
      template,
    });

    // one QR per certificate ID (pages 1+3 use BLS, pages 2+4 use HSFA)
    const baseUrl = process.env.VERIFY_BASE_URL || process.env.APP_URL || '';
    const qr = async (id, page) =>
      QRCode.toBuffer(`${baseUrl}/Certificates/VerifyECertifictae?id=${encodeURIComponent(id)}&c=${page}`, {
        width: 512, margin: 1,
      }).then((buf) => `data:image/png;base64,${buf.toString('base64')}`);

    doc.qrUrl = await qr(ids.bls, 1);
    await doc.save();

    res.status(201).json({ ...doc.toObject(), certificates: certIds.certificatesOf(doc) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET all
router.get('/', async (req, res) => {
  const certs = await Certificate.find().sort({ createdAt: -1 });
  res.json(certs);
});

// GET one — accepts Mongo _id, base id, …-HSFA or …-BLS
router.get('/:id', async (req, res) => {
  try {
    const cert = await findRecord(req.params.id);
    if (!cert) return res.status(404).json({ error: 'Not found' });
    res.json(verifyPayload(cert));
  } catch {
    res.status(404).json({ error: 'Not found' });
  }
});

// PUT — update editable fields (design never changes)
router.put('/:id', async (req, res) => {
  const allowed = [
    'holderName', 'courseName', 'trainingCenter', 'registrationId',
    'courseRed1', 'courseRed2', 'courseBlue', 'courseYellow',
    'eCertificateIDHsfa', 'eCertificateIDBls', 'template',
    'validFrom', 'expiryDate', 'status',
  ];
  const updates = {};
  allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
  if (req.body.eCertificateID !== undefined) {
    updates.eCertificateID = certIds.cleanBaseId(req.body.eCertificateID);
  }
  if (updates.eCertificateIDHsfa && updates.eCertificateIDHsfa === updates.eCertificateIDBls) {
    return res.status(400).json({ error: 'HSFA and BLS eCertificate IDs must be different' });
  }
  const cert = await Certificate.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!cert) return res.status(404).json({ error: 'Not found' });
  res.json({ ...cert.toObject(), certificates: certIds.certificatesOf(cert) });
});

// DELETE
router.delete('/:id', async (req, res) => {
  const cert = await Certificate.findByIdAndDelete(req.params.id);
  if (!cert) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

module.exports = router;
