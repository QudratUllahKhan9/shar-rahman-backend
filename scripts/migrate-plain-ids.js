/**
 * Purane records ko naye 2-plain-ID system par le aata hai.
 *
 *   node server/scripts/migrate-plain-ids.js            # dry run
 *   node server/scripts/migrate-plain-ids.js --apply    # asli update
 *
 * Kya karta hai:
 *  - eCertificateID me pada "-BLS" / "-HSFA" suffix hata deta hai
 *  - jinke paas doosra number nahi hai, unhe agla free number de deta hai
 *    (90901 -> 90902), taaki har certificate ka apna URL bane
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Certificate = require('../models/Certificate');
const certIds = require('../utils/certIds');

const APPLY = process.argv.includes('--apply');

(async () => {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI missing (.env)');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const docs = await Certificate.find().sort({ createdAt: 1 }).lean();
  const used = certIds.usedNumbersFrom(docs);

  console.log(`records: ${docs.length} | apply: ${APPLY}`);
  for (const d of docs) {
    const id1 = certIds.cleanId(d.eCertificateID);
    let id2 = certIds.cleanId(d.eCertificateID2);

    if (id1 !== d.eCertificateID) used.add(Number(id1));
    if (!id2) {
      const alloc = certIds.allocateIds(used, Number(id1) || undefined);
      id2 = alloc.id2;
    }
    if (id1 === id2) continue;

    console.log(`  ${d.holderName.slice(0, 22).padEnd(22)} ${d.eCertificateID} -> id1=${id1} id2=${id2}`);
    if (APPLY) {
      await Certificate.updateOne(
        { _id: d._id },
        { $set: { eCertificateID: id1, eCertificateID2: id2, eCertificateIDBls: '', eCertificateIDHsfa: '' } }
      );
    }
  }
  await mongoose.disconnect();
  console.log(APPLY ? 'done ✅' : 'dry run — kuch nahi badla (--apply lagao)');
})();
