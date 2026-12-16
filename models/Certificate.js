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
    // TWO plain, independent eCertificate IDs — har certificate ka apna number.
    //   90901 -> page 1 red cert + page 3 blue card
    //   90902 -> page 2 red cert + page 4 yellow card
    eCertificateID: { type: String, required: true, unique: true, trim: true },
    eCertificateID2: { type: String, default: '', trim: true, index: true },
    // purane records / backwards compatibility ke liye (abhi likhe nahi jaate)
    eCertificateIDHsfa: { type: String, default: '', trim: true, index: true },
    eCertificateIDBls: { type: String, default: '', trim: true, index: true },
    template: { type: String, default: 'sha_original', trim: true },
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
