require('dotenv').config();
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

async function run() {
  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (serviceAccountJson) {
      initializeApp({
        credential: cert(JSON.parse(serviceAccountJson))
      });
      console.log('Firebase admin initialized with credentials.');
    } else {
      console.error('No FIREBASE_SERVICE_ACCOUNT_JSON found.');
      process.exit(1);
    }
    
    const db = getFirestore();
    console.log('Fetching users...');
    
    const usersSnapshot = await db.collection('users').get();
    console.log(`Found ${usersSnapshot.size} users.`);
    
    let count = 0;
    const batchArray = [];
    let currentBatch = db.batch();
    
    usersSnapshot.forEach(doc => {
      const userRef = db.collection('users').doc(doc.id);
      currentBatch.set(userRef, {
        hasAccess: true,
        isPro: true,
        subscriptionActive: true,
        subscriptionStatus: 'active'
      }, { merge: true });
      
      count++;
      if (count % 500 === 0) {
        batchArray.push(currentBatch.commit());
        currentBatch = db.batch();
      }
    });
    
    if (count % 500 !== 0) {
      batchArray.push(currentBatch.commit());
    }
    
    await Promise.all(batchArray);
    console.log(`Successfully updated ${count} users to Pro.`);
    process.exit(0);
  } catch(e) {
    console.error('Error updating users:', e);
    process.exit(1);
  }
}

run();
