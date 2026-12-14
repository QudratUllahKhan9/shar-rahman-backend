const express = require('express');
const QRCode = require('qrcode');
const path = require('path');
const Certificate = require('../models/Certificate');
const cloudinary = require('../utils/cloudinary');
const { generatePdfBuffer } = require('../utils/generatePdf');

const router = express.Router();

function fmt(d) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// GET /api/certificates/verify/:id — public verify endpoint (id = eCertificateID or Mongo _id)
// Returns both flat fields and a nested `certificate` object so any frontend shape works.
router.get('/verify/:id', async (req, res) => {
  try {
    let cert = null;
    if (/^[0-9a-fA-F]{24}$/.test(req.params.id)) {
      cert = await Certificate.findById(req.params.id).lean();
    }
    if (!cert) cert = await Certificate.findOne({ eCertificateID: req.params.id }).lean();
    if (!cert) return res.status(404).json({ success: false, error: 'Certificate not found' });

    res.json({
      success: true,
      holderName: cert.holderName,
      courseName: cert.courseName,
      trainingCenter: cert.trainingCenter,
      validFrom: cert.validFrom,
      expiryDate: cert.expiryDate,
      status: cert.status,
      eCertificateID: cert.eCertificateID,
      registrationId: cert.registrationId || '',
      courseRed1: cert.courseRed1 || '',
      courseRed2: cert.courseRed2 || '',
      courseBlue: cert.courseBlue || '',
      courseYellow: cert.courseYellow || '',
      qrUrl: cert.qrUrl,
      pdfUrl: cert.pdfUrl,
      certificate: {
        certificateId: cert.eCertificateID,
        registrationId: cert.registrationId || '',
        holderName: cert.holderName,
        courseName: cert.courseName,
        trainingCenter: cert.trainingCenter,
        validFrom: cert.validFrom,
        expiryDate: cert.expiryDate,
        status: cert.status,
      },
    });
  } catch {
    res.status(404).json({ success: false, error: 'Certificate not found' });
  }
});

// POST /api/certificates  -> create, generate QR + PDF, upload to Cloudinary, save
router.post('/', async (req, res) => {
  try {
    const {
      holderName, courseName, trainingCenter,
      validFrom, expiryDate, status, eCertificateID,
      registrationId = '',
      courseRed1 = '', courseRed2 = '', courseBlue = '', courseYellow = '',
      template = 'classic',
    } = req.body;

    if (!holderName || !courseName || !trainingCenter || !validFrom || !expiryDate || !eCertificateID) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const exists = await Certificate.findOne({ eCertificateID });
    if (exists) return res.status(409).json({ error: 'eCertificateID already exists' });

    // 1. Save first so we get an _id for the verification URL
    const doc = await Certificate.create({
      holderName, courseName, trainingCenter, registrationId,
      courseRed1, courseRed2, courseBlue, courseYellow,
      validFrom, expiryDate, status: status || 'Active', eCertificateID,
      template,
    });

    const verifyUrl = `${process.env.VERIFY_BASE_URL || process.env.APP_URL}/Certificates/VerifyECertifictae?id=${encodeURIComponent(eCertificateID)}`;

    // 2. QR code (stored on Cloudinary)
    const qrBuffer = await QRCode.toBuffer(verifyUrl, { width: 512, margin: 1 });

    // 3. PDF via pure-JS pdfkit (no browser needed)
    const brandingDir = path.join(__dirname, '..', 'branding');
    const pdfBuffer = await generatePdfBuffer(
      {
        holderName,
        courseName,
        trainingCenter,
        validFrom: fmt(validFrom),
        expiry: fmt(expiryDate),
        eCertificateID,
      },
      qrBuffer,
      {
        logo1: path.join(brandingDir, 'logo1.png'),
        logo2: path.join(brandingDir, 'logo2.png'),
        seal: path.join(brandingDir, 'seal.png'),
        sign1: path.join(brandingDir, 'sign1.png'),
        sign2: path.join(brandingDir, 'sign2.png'),
      }
    );

    const pdfUpload = await cloudinary.uploader.upload(
      `data:application/pdf;base64,${pdfBuffer.toString('base64')}`,
      { folder: 'certificates/pdf', public_id: `cert_${eCertificateID}`, resource_type: 'raw' }
    );

    // QR upload to Cloudinary (after PDF so branding images can be read from disk)
    const qrUpload = await cloudinary.uploader.upload(
      `data:image/png;base64,${qrBuffer.toString('base64')}`,
      { folder: 'certificates/qr', public_id: `qr_${eCertificateID}` }
    );

    // 4. Persist URLs
    doc.qrUrl = qrUpload.secure_url;
    doc.pdfUrl = pdfUpload.secure_url;
    doc.cloudinaryPublicIds = { qr: qrUpload.public_id, pdf: pdfUpload.public_id };
    await doc.save();

    res.status(201).json(doc);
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

// GET one — accepts Mongo _id OR eCertificateID (used by public verify page)
router.get('/:id', async (req, res) => {
  try {
    let cert = null;
    if (/^[0-9a-fA-F]{24}$/.test(req.params.id)) {
      cert = await Certificate.findById(req.params.id);
    }
    if (!cert) cert = await Certificate.findOne({ eCertificateID: req.params.id });
    if (!cert) return res.status(404).json({ error: 'Not found' });
    res.json(cert);
  } catch {
    res.status(404).json({ error: 'Not found' });
  }
});

// PUT - update editable fields (certificate layout/design is never altered)
router.put('/:id', async (req, res) => {
  const allowed = [
    'holderName', 'courseName', 'trainingCenter', 'registrationId',
    'courseRed1', 'courseRed2', 'courseBlue', 'courseYellow',
    'validFrom', 'expiryDate', 'status', 'template',
  ];
  const updates = {};
  allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
  const cert = await Certificate.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!cert) return res.status(404).json({ error: 'Not found' });
  res.json(cert);
});

// DELETE
router.delete('/:id', async (req, res) => {
  const cert = await Certificate.findByIdAndDelete(req.params.id);
  if (!cert) return res.status(404).json({ error: 'Not found' });
  for (const pid of [cert.cloudinaryPublicIds?.qr, cert.cloudinaryPublicIds?.pdf]) {
    if (pid) await cloudinary.uploader.destroy(pid, { resource_type: 'raw' }).catch(() => {});
  }
  res.json({ ok: true });
});

module.exports = router;
