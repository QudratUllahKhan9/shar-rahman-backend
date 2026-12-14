const mongoose = require('mongoose');

const certificateSchema = new mongoose.Schema(
  {
    holderName: { type: String, required: true, trim: true },
    courseName: { type: String, required: true, trim: true },
    trainingCenter: { type: String, required: true, trim: true },
    validFrom: { type: Date, required: true },
    expiryDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Active', 'Expired', 'Revoked'],
      default: 'Active',
    },
    registrationId: { type: String, default: '', trim: true },
    // one course title per printed document (see coursePages.js on the client)
    courseRed1: { type: String, default: '', trim: true },
    courseRed2: { type: String, default: '', trim: true },
    courseBlue: { type: String, default: '', trim: true },
    courseYellow: { type: String, default: '', trim: true },
    eCertificateID: { type: String, required: true, unique: true, trim: true },
    qrUrl: { type: String, default: '' },
    pdfUrl: { type: String, default: '' },
    cloudinaryPublicIds: {
      qr: { type: String, default: '' },
      pdf: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Certificate', certificateSchema);
