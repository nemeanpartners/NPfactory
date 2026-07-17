import admin from 'firebase-admin';

try {
  admin.initializeApp();
  const db = admin.firestore();
  console.log('Firebase admin initialized.');
  
  // First, let's see if the user exists
  admin.auth().getUserByEmail('tryonapptestuser@gmail.com')
    .then(async (userRecord) => {
      console.log('Successfully fetched user data:', userRecord.toJSON());
      // Delete the user first to reset
      await admin.auth().deleteUser(userRecord.uid);
      console.log('Deleted the old auth user.');
      
      // Re-create as email/pw
      const newUser = await admin.auth().createUser({
        email: 'tryonapptestuser@gmail.com',
        emailVerified: true,
        password: 'Clickdin.123!',
        displayName: 'Apple Reviewer',
      });
      console.log('Successfully created new user:', newUser.uid);

      await db.collection('users').doc(newUser.uid).set({
        displayName: 'Apple Reviewer',
        email: 'tryonapptestuser@gmail.com',
        firstName: 'Apple',
        lastName: 'Reviewer',
        photoURL: 'https://www.google.com/favicon.ico',
        status: 'offline',
        lastActive: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log('Added to Firestore.');
      process.exit(0);
    })
    .catch((error) => {
      console.log('Error fetching user data:', error);
      process.exit(1);
    });
} catch(e) {
  console.error(e);
}
