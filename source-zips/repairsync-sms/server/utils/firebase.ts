import { getApp } from 'firebase/app';
import { getFirestore as getFirestoreFirebase } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';

let cachedDbId: string | undefined = undefined;
let configLoaded = false;

export function getDb() {
    if (!configLoaded) {
        try {
            const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
            if (fs.existsSync(configPath)) {
                const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
                cachedDbId = config.firestoreDatabaseId;
            }
        } catch (e) {
            console.error("Failed to read firebase config in getDb()");
        }
        configLoaded = true;
    }
    return getFirestoreFirebase(getApp(), cachedDbId || undefined);
}
