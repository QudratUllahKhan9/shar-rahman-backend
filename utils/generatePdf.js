const PDFDocument = require('pdfkit');
const fs = require('fs');

const W = 841.89; // A4 landscape pt
const H = 595.28;

// Pure-JS PDF generation (no browser / no Chrome needed)
function generatePdfBuffer(data, qrBuffer, opts = {}) {
  return new Promise((resolve, reject) => {
    const opt = {
      logo1: opts.logo1 && fs.existsSync(opts.logo1) ? opts.logo1 : null,
      logo2: opts.logo2 && fs.existsSync(opts.logo2) ? opts.logo2 : null,
      seal: opts.seal && fs.existsSync(opts.seal) ? opts.seal : null,
      sign1: opts.sign1 && fs.existsSync(opts.sign1) ? opts.sign1 : null,
      sign2: opts.sign2 && fs.existsSync(opts.sign2) ? opts.sign2 : null,
    };
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 0,
      info: { Title: `Certificate - ${data.holderName}` },
    });

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const ACCENT = '#d31027';
    const ACCENT2 = '#ea384d';
    const NAVY = '#16213e';

    // ---- background ----
    doc.rect(0, 0, W, H).fill('#ffffff');

    // ---- faint circular pattern ----
    doc.save();
    doc.lineWidth(1);
    doc.strokeOpacity(0.055);
    doc.strokeColor('#dc1e32');
    const r = 26, dx = 72, dy = 63;
    for (let x = dx / 2; x < W + r; x += dx) {
      for (let y = dy / 2; y < H + r; y += dy) {
        doc.circle(x, y, r).stroke();
      }
    }
    doc.restore();

    // ---- top swoosh ----
    doc.save();
    doc.lineCap('round');
    doc.moveTo(-10, 112).bezierCurveTo(210, 11, 632, 11, W + 10, 112);
    doc.lineWidth(12).strokeColor(ACCENT).stroke();
    doc.moveTo(-10, 127).bezierCurveTo(210, 30, 632, 30, W + 10, 127);
    doc.lineWidth(5).strokeColor(ACCENT2).strokeOpacity(0.65).stroke();
    doc.restore();

    // ---- logo placeholders (top-left / top-right) ----
    const logoBox = (x, imgPath) => {
      if (imgPath) {
        doc.image(imgPath, x + 4, 28, { fit: [80, 66] });
      } else {
        doc.save();
        doc.dash(4, 3);
        doc.lineWidth(1);
        doc.roundedRect(x, 26, 88, 70, 8).strokeColor('#d66').stroke();
        doc.undash();
        doc.font('Helvetica').fontSize(8);
        doc.fillColor('#ccaaaa').text('LOGO HERE', x, 55, { width: 88, align: 'center' });
        doc.restore();
      }
    };
    logoBox(44, opt.logo1);
    logoBox(W - 44 - 88, opt.logo2);

    // ---- title ----
    doc.font('Helvetica-Bold').fontSize(48);
    doc.fillColor(ACCENT);
    doc.text('CERTIFICATE OF', 0, 128, { width: W, align: 'center', characterSpacing: 2 });
    doc.font('Helvetica-Bold').fontSize(22).fillColor(ACCENT2);
    doc.text('Life Support Training', 0, 182, { width: W, align: 'center' });

    // ---- holder name ----
    doc.font('Times-Bold').fontSize(25).fillColor('#111111');
    doc.text(data.holderName, 60, 278, { width: W - 120, align: 'center' });
    const nameW = Math.min(doc.widthOfString(data.holderName) + 60, W - 120);
    doc.lineWidth(1);
    doc.moveTo((W - nameW) / 2 + 15, 315).lineTo((W + nameW) / 2 - 15, 315).strokeColor(NAVY).stroke();

    doc.font('Times-Italic').fontSize(14).fillColor('#555555');
    doc.text('has successfully completed', 0, 326, { width: W, align: 'center' });

    doc.font('Helvetica-Bold').fontSize(19).fillColor('#111111');
    doc.text(data.courseName, 0, 350, { width: W, align: 'center', characterSpacing: 0.5 });

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#222222');
    doc.text(`eCertificateID :${data.eCertificateID}`, 0, 380, { width: W, align: 'center' });

    // ---- training center (left) ----
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111');
    doc.text('TRAINING CENTER:', 44, 438, { width: 160, lineGap: 3 });
    doc.font('Helvetica').fontSize(11).fillColor('#333333');
    doc.text(data.trainingCenter, 44, 454, { width: 160, lineGap: 3 });

    // ---- dates ----
    const dateLine = (label, value, cx) => {
      doc.font('Times-Italic').fontSize(13).fillColor('#333333');
      const lw = doc.widthOfString(label + ':  ');
      doc.font('Times-Bold').fontSize(13).fillColor('#111111');
      const vw = doc.widthOfString(value);
      const total = lw + vw;
      const x0 = cx - total / 2;
      doc.font('Times-Italic').fillColor('#333333').text(`${label}:  `, x0, 452, { lineBreak: false });
      doc.font('Times-Bold').fillColor('#111111').text(value, x0 + lw, 452, { lineBreak: false, underline: false });
      doc.lineWidth(0.7).moveTo(x0 + lw, 469).lineTo(x0 + lw + vw, 469).strokeColor('#999999').stroke();
    };
    dateLine('Date of issue', data.validFrom, W * 0.38);
    dateLine('Date of expiry', data.expiry, W * 0.62);

    // ---- signatures + seal ----
    const signY = 505;
    const sign = (x, name, role, imgPath) => {
      if (imgPath) {
        doc.image(imgPath, x + 25, signY - 8, { fit: [140, 45] });
      } else {
        doc.font('Times-Italic').fontSize(28).fillColor('#1b3fa0');
        doc.text('Signature', x, signY, { width: 190, align: 'center' });
      }
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111');
      doc.text(name, x, signY + 40, { width: 190, align: 'center' });
      doc.font('Times-Italic').fontSize(9).fillColor('#333333');
      doc.text(role, x, signY + 55, { width: 190, align: 'center', lineGap: 1 });
    };
    sign(W / 2 - 330, 'Program Director', 'Training Center Committee', opt.sign1);

    // seal
    if (opt.seal) {
      doc.image(opt.seal, W / 2 - 40, signY - 8, { fit: [80, 80] });
    } else {
      doc.save();
      doc.dash(4, 3);
      doc.lineWidth(1);
      doc.circle(W / 2, signY + 32, 40).strokeColor('#4a6fb5').stroke();
      doc.undash();
      doc.font('Helvetica').fontSize(9).fillColor('#4a6fb5');
      doc.text('SEAL', W / 2 - 40, signY + 28, { width: 80, align: 'center' });
      doc.restore();
    }

    sign(W / 2 + 140, 'Medical Director', 'Training Center Committee', opt.sign2);

    // ---- QR: fixed bottom-right (same position in every certificate) ----
    const qrSize = 62;
    const qrX = W - qrSize - 30;
    const qrY = H - qrSize - 40;
    doc.rect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8).fill('#ffffff');
    doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
    doc.lineWidth(0.8).rect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8).strokeColor('#cccccc').stroke();

    doc.end();
  });
}

module.exports = { generatePdfBuffer };
