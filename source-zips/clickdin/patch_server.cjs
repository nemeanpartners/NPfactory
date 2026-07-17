const fs = require('fs');
const file = 'server.ts';
let content = fs.readFileSync(file, 'utf8');
const code = `
  app.get("/api/admin/upgrade-all", async (req, res) => {
    try {
      const { firestore } = getFirebaseAdminServices();
      const usersSnap = await firestore.collection('users').get();
      let count = 0;
      const batchArray = [];
      let currentBatch = firestore.batch();
      
      usersSnap.docs.forEach((doc) => {
        currentBatch.set(doc.ref, {
          hasAccess: true,
          isPro: true,
          subscriptionActive: true,
          subscriptionStatus: 'active'
        }, { merge: true });
        count++;
        if (count % 500 === 0) {
          batchArray.push(currentBatch.commit());
          currentBatch = firestore.batch();
        }
      });
      if (count % 500 !== 0) {
        batchArray.push(currentBatch.commit());
      }
      await Promise.all(batchArray);
      res.json({ success: true, count });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  });
`;
content = content.replace('app.post("/api/insights",', code + '\n  app.post("/api/insights",');
fs.writeFileSync(file, content);
