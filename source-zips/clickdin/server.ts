import express from "express";
import path from "path";
import nodemailer from "nodemailer";
import http2 from "node:http2";
import { createSign } from "node:crypto";
import { createServer as createViteServer } from "vite";
import { createProxyMiddleware } from "http-proxy-middleware";
import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";
import { applicationDefault, cert, getApps, initializeApp as initializeAdminApp } from "firebase-admin/app";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import firebaseAppletConfig from "./firebase-applet-config.json";

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

let adminInitialized = false;
const firestoreDatabaseId = process.env.FIRESTORE_DATABASE_ID || firebaseAppletConfig.firestoreDatabaseId;
const apnsKeyId = process.env.APPLE_APNS_KEY_ID || "";
const apnsTeamId = process.env.APPLE_APNS_TEAM_ID || "";
const apnsPrivateKey = process.env.APPLE_APNS_PRIVATE_KEY || "";
const apnsDevelopmentKeyId = process.env.APPLE_APNS_DEVELOPMENT_KEY_ID || "";
const apnsDevelopmentPrivateKey = process.env.APPLE_APNS_DEVELOPMENT_PRIVATE_KEY || "";
const apnsTopic = process.env.APPLE_APNS_TOPIC || "com.clickin.wrappernemeanpartners";
const cachedApnsJwt = new Map<string, { token: string; createdAt: number }>();

function getFirebaseAdminServices() {
  if (!adminInitialized) {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (getApps().length === 0) {
      if (serviceAccountJson) {
        initializeAdminApp({
          credential: cert(JSON.parse(serviceAccountJson)),
        });
      } else {
        initializeAdminApp({
          credential: applicationDefault(),
        });
      }
    }
    adminInitialized = true;
  }

  return {
    firestore: getAdminFirestore(getApps()[0], firestoreDatabaseId),
    messaging: getMessaging(),
  };
}

function base64UrlEncode(value: Buffer | string) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value);
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function isApnsConfigured() {
  return Boolean(apnsKeyId && apnsTeamId && apnsPrivateKey);
}

function getApnsJwt(environment: "development" | "production") {
  const keyId = environment === "development" && apnsDevelopmentKeyId
    ? apnsDevelopmentKeyId
    : apnsKeyId;
  const privateKey = environment === "development" && apnsDevelopmentPrivateKey
    ? apnsDevelopmentPrivateKey
    : apnsPrivateKey;

  if (!keyId || !apnsTeamId || !privateKey) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const cached = cachedApnsJwt.get(environment);
  if (cached && now - cached.createdAt < 50 * 60) {
    return cached.token;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claims = base64UrlEncode(JSON.stringify({ iss: apnsTeamId, iat: now }));
  const unsignedToken = `${header}.${claims}`;
  const signer = createSign("sha256");
  signer.update(unsignedToken);
  signer.end();
  const normalizedPrivateKey = privateKey.replace(/\\n/g, "\n").trim();
  const signature = signer.sign({ key: normalizedPrivateKey, dsaEncoding: "ieee-p1363" });
  const jwt = `${unsignedToken}.${base64UrlEncode(signature)}`;

  cachedApnsJwt.set(environment, { token: jwt, createdAt: now });
  return jwt;
}

async function sendApnsNotification({
  apnsToken,
  apnsEnvironment,
  conversationId,
  messageId,
  senderName,
  body,
}: {
  apnsToken: string;
  apnsEnvironment?: string | null;
  conversationId: string;
  messageId: string;
  senderName: string;
  body: string;
}) {
  const environment = apnsEnvironment === "production" ? "production" : "development";
  const jwt = getApnsJwt(environment);
  if (!jwt) {
    throw new Error("APNs credentials are not configured on the server");
  }

  const host = environment === "production"
    ? "https://api.push.apple.com"
    : "https://api.sandbox.push.apple.com";

  return await new Promise<{ ok: true }>((resolve, reject) => {
    const client = http2.connect(host);
    client.on("error", (error) => {
      client.close();
      reject(error);
    });

    const request = client.request({
      ":method": "POST",
      ":path": `/3/device/${apnsToken}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": apnsTopic,
      "apns-push-type": "alert",
      "apns-priority": "10",
    });

    let responseBody = "";
    let statusCode = 0;
    request.setEncoding("utf8");
    request.on("response", (headers) => {
      statusCode = Number(headers[":status"] || 0);
    });
    request.on("data", (chunk) => {
      responseBody += chunk;
    });
    request.on("end", () => {
      client.close();
      if (statusCode >= 200 && statusCode < 300) {
        resolve({ ok: true });
        return;
      }

      reject(new Error(`APNs responded with ${statusCode}: ${responseBody || "no body"}`));
    });
    request.on("error", (error) => {
      client.close();
      reject(error);
    });

    request.write(JSON.stringify({
      aps: {
        alert: {
          title: `Message from ${senderName}`,
          body,
        },
        sound: "default",
        badge: 1,
        category: "OPEN_CONVERSATION",
        "thread-id": conversationId,
      },
      senderName,
      body,
      conversationId,
      messageId,
    }));
    request.end();
  });
}

// Helper heuristic-based local fallbacks if Gemini API is exhausted, rate limited, or offline
function getLocalInsightsFallback(text: string) {
  const normalized = text.toLowerCase().trim();
  
  let category = "friendly_neutral";
  if (normalized.includes("?") || normalized.startsWith("who") || normalized.startsWith("what") || normalized.startsWith("where") || normalized.startsWith("when") || normalized.startsWith("why") || normalized.startsWith("how") || normalized.startsWith("r u") || normalized.startsWith("are you")) {
    category = "question";
  } else if (normalized.includes("ugly") || normalized.includes("suck") || normalized.includes("hate") || normalized.includes("angry") || normalized.includes("mad") || normalized.includes("annoyed") || normalized.includes("shut up") || normalized.includes("stop") || normalized.includes("stupid") || normalized.includes("bother") || normalized.includes("worst")) {
    category = "conflict";
  } else if (normalized.includes("love") || normalized.includes("heart") || normalized.includes("miss") || normalized.includes("sweet") || normalized.includes("thanks") || normalized.includes("thank you") || normalized.includes("great") || normalized.includes("awesome")) {
    category = "affectionate";
  } else if (normalized.length < 10) {
    category = "short";
  }

  if (category === "question") {
    return {
      insights: "The sender is asking a direct question, seeking interaction or clarification.",
      suggestions: [
        { type: "Warm & Open", reply: "Hey there! Yes, I'm here. How is everything going?" },
        { type: "Direct & Clear", reply: "Yeah, I'm here. What's on your mind?" },
        { type: "Casual Check-in", reply: "Hey! Sorry, just saw this. What are you up to?" }
      ],
      spaceAdvice: "Since this is an active question seeking connection, a direct and friendly response is recommended to sustain the conversation."
    };
  } else if (category === "conflict") {
    return {
      insights: "Friction or frustration is detected. The sender might be expressing a boundary or feeling irritated.",
      suggestions: [
        { type: "Soft / De-escalating", reply: "I'm sorry you are feeling frustrated. Let's take a breath and talk when we're calmer." },
        { type: "Clear Boundary", reply: "I hear your frustration, but I need us to express our opinions constructively." },
        { type: "Seeking Clarity / Open", reply: "Can you help me understand where that's coming from? I want to make things right." }
      ],
      spaceAdvice: "Friction is present. It might be helpful to acknowledge their feelings first, then propose a short breather to let things cool down."
    };
  } else if (category === "affectionate") {
    return {
      insights: "A warm and appreciative message showing positive sentiment or affectionate connection.",
      suggestions: [
        { type: "Reciprocal Warmth", reply: "Aww, thank you! That means a lot to me. Wishing you a wonderful day too!" },
        { type: "Casual & Sweet", reply: "You're the best! Thanks for the nice words." },
        { type: "Playful / Happy", reply: "Haha, thanks! Always happy to chat with you." }
      ],
      spaceAdvice: "No space needed! The conversation flow is highly positive and supportive. Feel free to reply warmly and share in the positive vibe."
    };
  } else if (category === "short") {
    return {
      insights: "A brief, casual ping keeping the contact light and immediate.",
      suggestions: [
        { type: "Casual Ping", reply: "Hey! What's up?" },
        { type: "Warm Greeting", reply: "Hey! Hope you're having a good day. What are you up to?" },
        { type: "Friendly & Brief", reply: "Hey! Good to hear from you." }
      ],
      spaceAdvice: "This is a low-stakes message. A lightweight, standard casual response works best to keep the momentum going."
    };
  } else {
    return {
      insights: "This message has a neutral to positive tone, discussing general updates or topic-focused matters.",
      suggestions: [
        { type: "Supportive", reply: "Got it! Thanks for sharing and keeping me updated." },
        { type: "Curious Inquiry", reply: "Oh interesting! How did that happen? Tell me more." },
        { type: "Casual Engagement", reply: "That sounds good! Let know if there's anything else about it." }
      ],
      spaceAdvice: "The exchange is balanced and straightforward. A simple, supportive response keeps the chat flow stable."
    };
  }
}

function getLocalRewriteFallback(text: string) {
  const normalized = text.toLowerCase().trim();
  let score = 85;
  let feedback = "This is a straightforward message. It gets the point across but could be phrased slightly more constructively.";
  let rewrite = text;

  if (normalized.includes("ugly") || normalized.includes("suck") || normalized.includes("hate") || normalized.includes("stupid")) {
    score = 35;
    feedback = "The message contains hostile language or insults, which can trigger defensive behavior and escalation.";
    rewrite = "I'm feeling really frustrated and disappointed with how things are going right now, and I think we need to talk about it constructively.";
  } else if (normalized.includes("shut up") || normalized === "shut up") {
    score = 40;
    feedback = "Telling someone to shut up is highly dismissive and creates resistance.";
    rewrite = "I'm feeling really overwhelmed right now and need some space. Can we stop this conversation for a little while?";
  } else if (normalized.includes("why did you") || normalized.includes("you always") || normalized.includes("you never")) {
    score = 60;
    feedback = "Using generalized blame words like 'always' or 'never' can make the other person defensive.";
    rewrite = "I felt a bit hurt by what happened, and I'd love it if we could check in and clarify where we both stand.";
  } else if (normalized.length < 5) {
    score = 75;
    feedback = "Extremely short messages can sometimes feel abrupt or lacking context.";
    rewrite = `${text}! Hope you're doing well. What's up?`;
  } else {
    score = 90;
    feedback = "This message is clear and conversational. It has a good balance of directness and tone.";
    if (!text.endsWith(".") && !text.endsWith("?") && !text.endsWith("!")) {
      rewrite = text + ".";
    }
  }

  return { score, feedback, rewrite };
}

function getLocalProfileFallback(messages: any[], peerName: string, myName: string, peerId: string) {
  const bdays: string[] = [];
  const annivs: string[] = [];
  const dislikes: string[] = [];
  const likes: string[] = [];
  
  let peerMsgCount = 0;
  let myMsgCount = 0;
  let hasQuestion = false;
  let hasNegative = false;
  let hasAffection = false;

  for (const m of messages) {
    if (!m.text) continue;
    const txt = m.text.toLowerCase();
    const isPeer = m.senderId === peerId;
    if (isPeer) {
      peerMsgCount++;
      if (txt.includes("birthday") || txt.includes("born")) {
        bdays.push(m.text);
      }
      if (txt.includes("anniversary") || txt.includes("together")) {
        annivs.push(m.text);
      }
      if (txt.includes("dislike") || txt.includes("hate") || txt.includes("annoy")) {
        dislikes.push(m.text);
        hasNegative = true;
      }
      if (txt.includes("favorite") || txt.includes("like") || txt.includes("love")) {
        likes.push(m.text);
        if (txt.includes("love")) hasAffection = true;
      }
      if (txt.includes("?")) {
        hasQuestion = true;
      }
    } else {
      myMsgCount++;
    }
  }

  let temperature = 5;
  let temperatureLabel = "NEUTRAL";
  let temperatureTagline = "STABLE CONNECTION.";

  if (hasNegative) {
    temperature = 7;
    temperatureLabel = "HEATED";
    temperatureTagline = "SLIGHT TENSION OR FRICTION DETECTED.";
  } else if (hasAffection) {
    temperature = 8;
    temperatureLabel = "WARM";
    temperatureTagline = "GOOD ENERGY & MUTUAL APPRECIATION.";
  } else if (peerMsgCount > 0 && myMsgCount === 0) {
    temperature = 3;
    temperatureLabel = "COOL";
    temperatureTagline = "AWAITING USER RESPONSE.";
  }

  let commStyle = "Direct & Conversational";
  if (peerMsgCount > 5 && hasQuestion) {
    commStyle = "Highly Engaged & Inquisitive";
  } else if (peerMsgCount < 2) {
    commStyle = "Quiet or Reserved";
  }

  return {
    temperature,
    temperatureLabel,
    temperatureTagline,
    birthday: bdays.length > 0 ? bdays[0].slice(0, 100) : "Not specified",
    anniversary: annivs.length > 0 ? annivs[0].slice(0, 100) : "Not specified",
    values: "Not specified (Requires more chat history)",
    loveLanguages: "Not specified (Requires more chat history)",
    communicationStyle: commStyle,
    conflictTriggers: hasNegative ? "Direct confrontation or perceived insincerity" : "Not specified",
    stressSigns: hasNegative ? "Dismissive terms or abrupt messaging" : "Not specified",
    boundaries: "Not specified",
    supportPreferences: "Not specified",
    giftIdeas: likes.length > 0 ? `Inferred from interest: "${likes[0].slice(0, 50)}"` : "Not specified",
    giftFavourites: likes.length > 0 ? likes.join(", ").slice(0, 150) : "Not specified",
    giftDislikes: dislikes.length > 0 ? dislikes.join(", ").slice(0, 150) : "Not specified",
    personalNotes: `Active conversations. Sent ${peerMsgCount} messages. User sent ${myMsgCount} messages.`
  };
}

import Stripe from "stripe";

// Initialize Stripe lazily or with a dummy key if not provided so build doesn't fail
const stripeSecretKey = process.env.STRIPE_SECRET_KEY || "sk_test_dummy";
const stripe = new Stripe(stripeSecretKey, {
  apiVersion: "2024-04-10" as any,
});

function getStripeKeyMode(): "live" | "test" | "missing" | "invalid" {
  const key = process.env.STRIPE_SECRET_KEY || "";
  if (!key || key === "sk_test_dummy") return "missing";
  if (key.startsWith("sk_live_")) return "live";
  if (key.startsWith("sk_test_")) return "test";
  return "invalid";
}

async function verifyStripeCredentials() {
  try {
    await stripe.customers.list({ limit: 1 });
    return { reachable: true as const, error: null };
  } catch (error: any) {
    const message = error?.message || "Stripe API error";
    if (message.includes("Invalid API Key")) {
      return { reachable: false as const, error: "Invalid API key" };
    }
    return { reachable: false as const, error: message };
  }
}

function getConfiguredPriceType(value?: string) {
  if (!value) return "fallback_dynamic";
  if (value.startsWith("price_")) return "price";
  if (value.startsWith("prod_")) return "product";
  return "unknown";
}

function isStaleStripeCustomerError(error: any): boolean {
  const message = error?.message || "";
  return (
    error?.code === "resource_missing" ||
    message.includes("No such customer") ||
    message.includes("a similar object exists in test mode") ||
    message.includes("a similar object exists in live mode")
  );
}

async function getOrCreateStripeCustomer(
  userRef: FirebaseFirestore.DocumentReference,
  userData: FirebaseFirestore.DocumentData | undefined,
  userId: string,
  userEmail?: string
): Promise<string> {
  let customerId = userData?.stripeCustomerId as string | undefined;

  const createAndPersist = async () => {
    const customer = await stripe.customers.create({
      email: userEmail,
      metadata: { userId },
    });
    await userRef.set({ stripeCustomerId: customer.id }, { merge: true });
    return customer.id;
  };

  if (!customerId) {
    return createAndPersist();
  }

  try {
    await stripe.customers.retrieve(customerId);
    return customerId;
  } catch (error: any) {
    if (!isStaleStripeCustomerError(error)) {
      throw error;
    }

    console.warn(
      `Replacing stale Stripe customer ${customerId} for user ${userId}: ${error?.message || "unknown error"}`
    );

    const preserveAccess = userData?.hasAccess === true;
    await userRef.set(
      {
        stripeCustomerId: null,
        subscriptionId: null,
        subscriptionActive: false,
        subscriptionStatus: null,
        ...(preserveAccess ? {} : { isPro: false }),
      },
      { merge: true }
    );

    return createAndPersist();
  }
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  const PORT = 3000;

  app.use('/__/auth', createProxyMiddleware({
    target: `https://${firebaseAppletConfig.projectId}.firebaseapp.com`,
    changeOrigin: true,
  }));

  // Webhook needs raw body
  app.post("/api/billing/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!endpointSecret) {
      return res.status(400).send("Webhook secret not configured");
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig as string, endpointSecret);
    } catch (err: any) {
      console.error("Webhook Error:", err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.client_reference_id;
      if (userId) {
        const { firestore } = getFirebaseAdminServices();
        const userRef = firestore.doc(`users/${userId}`);
        const now = Date.now();
        await userRef.set({ 
          subscriptionActive: true,
          stripeCustomerId: session.customer,
          subscriptionId: session.subscription,
          isPro: true,
          subscriptionStatus: 'active',
          subscription: {
            status: 'active',
            paymentDate: now,
            renewalDate: now + (30 * 24 * 60 * 60 * 1000), // 30 days
            sessionId: session.id
          }
        }, { merge: true });
        console.log(`Updated user ${userId} to Pro via webhook.`);
      }
    }

    res.json({ received: true });
  });

  app.use(express.json());

  // Email SMTP transporter utility
  async function getMailTransporter() {
    const host = process.env.EMAIL_SMTP_HOST;
    const port = process.env.EMAIL_SMTP_PORT ? parseInt(process.env.EMAIL_SMTP_PORT) : 587;
    const user = process.env.EMAIL_SMTP_USER;
    const pass = process.env.EMAIL_SMTP_PASS;

    if (host && user && pass) {
      return {
        transporter: nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: {
            user,
            pass,
          },
        }),
        from: process.env.EMAIL_FROM || user,
        isTest: false,
      };
    }

    console.log("ℹ️ No production SMTP credentials found. Creating dynamic Ethereal test account...");
    const testAccount = await nodemailer.createTestAccount();
    return {
      transporter: nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      }),
      from: "support@clickdin.app",
      isTest: true,
    };
  }

  // API Route: Send a confirmation email for an inquiry
  app.post("/api/email/inquiry", async (req, res) => {
    try {
      const { name, email, message } = req.body;
      if (!email || !message) {
        return res.status(400).json({ error: "Email and message are required" });
      }

      const mailConfig = await getMailTransporter();
      
      const htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <h2 style="color: #2563eb; margin-top: 0;">Inquiry Received!</h2>
          <p>Hi <strong>${name || 'there'}</strong>,</p>
          <p>We have successfully received your inquiry and our support team will assist you shortly.</p>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="color: #64748b; font-size: 14px; text-transform: uppercase; font-weight: bold; margin-bottom: 8px;">Your Message Details:</p>
          <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; border-left: 4px solid #2563eb; white-space: pre-wrap; font-size: 15px; color: #334155; line-height: 1.5;">${message}</div>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-bottom: 0;">ClickdIn Support Team &bull; Secure Guest Help Desk</p>
        </div>
      `;

      const info = await mailConfig.transporter.sendMail({
        from: `"ClickdIn Help Desk" <${mailConfig.from}>`,
        to: email,
        subject: `[ClickdIn] We received your inquiry!`,
        text: `Hi ${name || 'there'},\n\nWe have successfully received your inquiry and our support team will assist you shortly.\n\nYour message details:\n\n${message}\n\n--\nClickdIn Support Team`,
        html: htmlContent,
      });

      let previewUrl = "";
      if (mailConfig.isTest) {
        previewUrl = nodemailer.getTestMessageUrl(info) || "";
        console.log(`✉️ [SMTP TEST] Inquiry Confirmation Sent! Preview: ${previewUrl}`);
      } else {
        console.log(`✉️ [SMTP PROD] Inquiry Confirmation Sent to ${email}! MessageId: ${info.messageId}`);
      }

      res.json({ success: true, previewUrl });
    } catch (error: any) {
      console.error("Error sending inquiry confirmation email:", error);
      res.status(500).json({ error: error.message || "Failed to send email" });
    }
  });

  // API Route: Send response email when admin replies
  app.post("/api/email/reply", async (req, res) => {
    try {
      const { name, email, originalMessage, reply } = req.body;
      if (!email || !reply) {
        return res.status(400).json({ error: "Email and reply content are required" });
      }

      const mailConfig = await getMailTransporter();
      
      const htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <h2 style="color: #10b981; margin-top: 0;">Response from ClickdIn Support</h2>
          <p>Hi <strong>${name || 'there'}</strong>,</p>
          <p>Our administration team has responded to your inquiry:</p>
          
          <div style="background-color: #f0fdf4; padding: 16px; border-radius: 8px; border-left: 4px solid #10b981; white-space: pre-wrap; font-size: 15px; color: #166534; line-height: 1.5; margin-bottom: 20px; font-weight: 500;">${reply}</div>
          
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          
          <p style="color: #64748b; font-size: 13px; text-transform: uppercase; font-weight: bold; margin-bottom: 8px;">Original Inquiry Details:</p>
          <div style="background-color: #f8fafc; padding: 12px; border-radius: 8px; border-left: 4px solid #cbd5e1; white-space: pre-wrap; font-size: 14px; color: #475569; line-height: 1.4;">${originalMessage || 'Not specified'}</div>
          
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-bottom: 0;">ClickdIn Administrative Desk &bull; Secure Support Team</p>
        </div>
      `;

      const info = await mailConfig.transporter.sendMail({
        from: `"ClickdIn Support" <${mailConfig.from}>`,
        to: email,
        subject: `[ClickdIn Support] Re: Your support inquiry`,
        text: `Hi ${name || 'there'},\n\nOur administration team has responded to your inquiry:\n\n${reply}\n\n---\nOriginal message details:\n${originalMessage}\n\n--\nClickdIn Administrative Desk`,
        html: htmlContent,
      });

      let previewUrl = "";
      if (mailConfig.isTest) {
        previewUrl = nodemailer.getTestMessageUrl(info) || "";
        console.log(`✉️ [SMTP TEST] Admin Reply Sent! Preview: ${previewUrl}`);
      } else {
        console.log(`✉️ [SMTP PROD] Admin Reply Sent to ${email}! MessageId: ${info.messageId}`);
      }

      res.json({ success: true, previewUrl });
    } catch (error: any) {
      console.error("Error sending reply email:", error);
      res.status(500).json({ error: error.message || "Failed to send email" });
    }
  });

  // API routes FIRST
  app.get("/api/billing/status", async (_req, res) => {
    const mode = getStripeKeyMode();
    const webhookConfigured = Boolean(process.env.STRIPE_WEBHOOK_SECRET);
    const priceProMonthly = process.env.STRIPE_PRICE_PRO_MONTHLY || "";
    const appUrl = process.env.APP_URL || "https://clickin-183235851520.asia-southeast1.run.app";
    const stripeCheck = mode === "live" || mode === "test"
      ? await verifyStripeCredentials()
      : { reachable: false, error: "Stripe secret key is not configured" };

    const productionReady =
      mode === "live" &&
      stripeCheck.reachable &&
      webhookConfigured;

    res.json({
      productionReady,
      mode,
      stripeReachable: stripeCheck.reachable,
      stripeError: stripeCheck.error,
      webhookConfigured,
      priceProMonthlyConfigured: Boolean(priceProMonthly),
      priceProMonthlyType: getConfiguredPriceType(priceProMonthly),
      appUrl,
      webhookUrl: `${appUrl}/api/billing/webhook`,
      successUrl: `${appUrl}/payments/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${appUrl}/subscribe?canceled=1`,
    });
  });

  app.post("/api/billing/checkout-session", async (req, res) => {
    try {
      const { plan, interval, userId, userEmail } = req.body;
      if (!userId) return res.status(400).json({ error: "Missing userId" });

      const { firestore } = getFirebaseAdminServices();
      const userRef = firestore.doc(`users/${userId}`);
      const userDoc = await userRef.get();
      const customerId = await getOrCreateStripeCustomer(
        userRef,
        userDoc.data(),
        userId,
        userEmail
      );

      // Determine price based on plan
      let unit_amount = 899; // Default to $8.99 for Professional
      if (plan === "Professional") {
        unit_amount = 899;
      } else if (plan === "Starter") {
        unit_amount = 500;
      } else if (plan === "Enterprise") {
        unit_amount = 4900;
      } else {
        return res.status(400).json({ error: "Invalid plan" });
      }

      const APP_URL = process.env.APP_URL || "https://clickdin-183235851520.asia-southeast1.run.app";
      
      console.log("Stripe baseUrl APP_URL:", APP_URL);

      // Dynamically resolve line item based on environment config and plan
      let lineItem: any = null;
      const configuredKey = plan === "Professional" ? process.env.STRIPE_PRICE_PRO_MONTHLY : undefined;

      if (configuredKey && configuredKey.startsWith("price_")) {
        // If it's a specific Stripe Price ID
        lineItem = {
          price: configuredKey,
          quantity: 1,
        };
      } else if (configuredKey && configuredKey.startsWith("prod_")) {
        // If it's a specific Stripe Product ID, bind price_data to it
        lineItem = {
          price_data: {
            currency: "usd",
            product: configuredKey,
            unit_amount: unit_amount,
            recurring: {
              interval: "month",
            },
          },
          quantity: 1,
        };
      } else {
        // Fallback to dynamic price_data creation
        lineItem = {
          price_data: {
            currency: "usd",
            product_data: {
              name: `ClickdIn ${plan} Subscription`,
            },
            unit_amount: unit_amount,
            recurring: {
              interval: "month",
            },
          },
          quantity: 1,
        };
      }

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        client_reference_id: userId,
        payment_method_types: ["card"],
        mode: "subscription",
        metadata: {
          firebaseUid: userId,
          plan: plan || '',
          interval: interval || ''
        },
        line_items: [lineItem],
        success_url: `${APP_URL}/payments/success?session_id={CHECKOUT_SESSION_ID}&return=app`,
        cancel_url: `${APP_URL}/subscribe?canceled=1&return=app`,
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Stripe checkout error:", error);
      const message = error?.message || "Failed to create checkout session";
      const safeMessage = message.includes("Invalid API Key")
        ? "Stripe billing is not configured correctly. Check the server Stripe secret key."
        : message;
      res.status(500).json({ error: safeMessage });
    }
  });

  app.get("/api/billing/checkout-session/:sessionId", async (req, res) => {
    try {
      const { sessionId } = req.params;
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const userId = session.metadata?.firebaseUid || session.client_reference_id;
      
      if (userId && session.payment_status === "paid") {
        const { firestore } = getFirebaseAdminServices();
        const userRef = firestore.doc(`users/${userId}`);
        const now = Date.now();
        await userRef.set({ 
          subscriptionActive: true,
          stripeCustomerId: session.customer,
          subscriptionId: session.subscription,
          isPro: true,
          subscriptionStatus: 'active',
          subscription: {
            status: 'active',
            paymentDate: now,
            renewalDate: now + (30 * 24 * 60 * 60 * 1000), // 30 days
            sessionId: session.id
          }
        }, { merge: true });
      }
      
      res.json({ session });
    } catch (error) {
      console.error("Stripe session retrieve error:", error);
      res.status(500).json({ error: "Failed to retrieve session" });
    }
  });

  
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

  app.post("/api/insights", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }

      const prompt = `Analyze this chat message and provide communication insights and helpful coaching advice.
Original message: "${text}"

We need:
1. A brief analysis of tone, emotions, and subtext (keep it under 2 sentences).
2. At least 3 detailed, mature suggested replies written in a natural, casual, first-person human voice (no robotic or corporate preachy style).
3. Relationship coaching advice on whether the user should reply, or if they should give the other person space, explaining why.

Format strictly as JSON:
{
  "insights": "A summary of tone and emotion.",
  "suggestions": [
    { "type": "Soft / De-escalating", "reply": "A casual, mature response that de-escalates tension." },
    { "type": "Clear Boundary", "reply": "A firm, direct expression of boundaries without aggression." },
    { "type": "Seeking Clarity / Open", "reply": "A curious, collaborative response seeking to understand." }
  ],
  "spaceAdvice": "Specific guidance on whether they need distance or space or immediate resolution, and why."
}`;
      
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({
        insights: parsed.insights || "No insight generated.",
        suggestions: parsed.suggestions || [],
        spaceAdvice: parsed.spaceAdvice || "No specific advice generated."
      });
    } catch (error) {
      console.warn("Gemini API error (resorting to heuristic backup):", error);
      try {
        const fallback = getLocalInsightsFallback(req.body.text || "");
        res.json(fallback);
      } catch (fallbackError) {
        console.error("Insights fallback failed:", fallbackError);
        res.status(500).json({ error: "Failed to generate insights" });
      }
    }
  });

  app.post("/api/rewrite", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }

      const prompt = `Analyze this chat message from a user. Provide:
1. A constructive, helpful feedback on the message clarity and tone.
2. A score from 0 to 100 representing its communication quality.
3. A rewritten version of this message that is strictly written from the user's first-person perspective, directly ready to be sent in a chat window.

CRITICAL RULES FOR REWRITING:
- ALWAYS match the underlying intent, emotion, or disagreement of the user, but express it constructively, directly, and maturely from the user's first-person perspective.
- Avoid robotic, preachy, lecturing, or moderator-like advice (e.g., NEVER say "Let's keep our communication respectful", "I demand we be polite", or "Please ensure all our communication is positive"). A real person sending a message does not speak like a corporate safety bot.
- If the original message is highly offensive, an insult, or rude (e.g., "ur ugly" or "shut up" or "you suck"):
  - Decode the underlying feeling (annoyance, anger, frustration, disappointment, or feeling unheard).
  - Rewrite it to express that exact emotional boundary or grievance honestly, directly, and in a mature human voice.
  - Examples of good mature human translations:
    * "ur ugly" -> "I'm really not happy with how things are between us right now." or "I'm feeling pretty annoyed with you right now."
    * "shut up" -> "I really don't want to hear this right now, can we stop?" or "I need a break from this topic."
    * "you suck" -> "I'm really disappointed and frustrated with this."
- Always keep the tone casual, conversational, and direct—like an actual chat message.

Format strictly as JSON:
{
  "score": 85,
  "feedback": "Short constructive feedback.",
  "rewrite": "The actual rewritten message ready to send from the sender's perspective"
}

Message: "${text}"`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const resultText = response.text || "{}";
      const parsed = JSON.parse(resultText);

      res.json({
        score: parsed.score || 0,
        feedback: parsed.feedback || "Good message.",
        rewrite: parsed.rewrite || text
      });
    } catch (error) {
      console.warn("Gemini API error in rewrite (resorting to heuristic backup):", error);
      try {
        const fallback = getLocalRewriteFallback(req.body.text || "");
        res.json(fallback);
      } catch (fallbackError) {
        console.error("Rewrite fallback failed:", fallbackError);
        res.status(500).json({ error: "Failed to generate rewrite/feedback" });
      }
    }
  });

  app.post("/api/rate-text", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text is required" });
      }

      const prompt = `Analyze this chat message from a user. Rate its constructive communication, tone, and relationship-building quality on a scale from 1 to 10 (where 1 is highly destructive, toxic, defensive, passive-aggressive, or passive, and 10 is exceptionally mature, assertive, calm, constructive, and emotionally intelligent).
      
      Provide:
      1. A rating from 1 to 10 (integer).
      2. A very brief, constructive, 1-sentence explanation of why it received this rating (max 15 words).

      Format strictly as JSON:
      {
        "rating": 7,
        "explanation": "Direct and honest, but could frame things a bit more collaboratively."
      }

      Message: "${text}"`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const resultText = response.text || "{}";
      const parsed = JSON.parse(resultText);
      
      let rating = parsed.rating ? parseInt(parsed.rating) : 7;
      if (isNaN(rating) || rating < 1 || rating > 10) {
        rating = 7;
      }

      res.json({
        rating: rating,
        explanation: parsed.explanation || "Well-balanced message structure."
      });
    } catch (error) {
      console.warn("Gemini API error in rate-text (resorting to heuristic backup):", error);
      const len = (req.body.text || "").length;
      let rating = 5;
      if (len > 15) rating = 8;
      if (len < 5) rating = 3;
      res.json({
        rating: rating,
        explanation: "Analysis completed offline. Your message seems average in tone."
      });
    }
  });

  app.post("/api/generate-profile", async (req, res) => {
    try {
      const { messages, peerName, myName, peerId } = req.body;
      if (!Array.isArray(messages)) {
        return res.status(400).json({ error: "Messages array is required" });
      }

      // Convert messages to text prompt context
      const chatHistoryText = messages
        .filter((m: any) => m.text)
        .map((m: any) => {
          const sender = m.senderId === peerId ? peerName : myName;
          return `${sender}: ${m.text}`;
        })
        .join("\n");

      const prompt = `Analyze the following chat transcript between "${myName}" and "${peerName}". 
Build a comprehensive profile dossier about "${peerName}".
Extract information strictly based on what is stated, implied, or can be inferred in the message history. If something is unknown or not discussed at all, keep it as "Not specified".

Here is the chat history:
"""
${chatHistoryText}
"""

Provide the output strictly in the following JSON template format:
{
  "temperature": 1 to 10 (a number where 1 is cold/icy/silent, 5 is neutral/pleasant, 10 is burning hot, heated, highly passionate, or conflictual. If there is pleasant warm contact with positive energy, rate it around 4 to 8. Adjust based on recent conversation tone. Must be a valid integer),
  "temperatureLabel": "e.g. COOL, WARM, NEUTRAL, HOT, HEATED, ICY, COLD",
  "temperatureTagline": "A short, all-caps message describing the vibe, e.g. 'GOOD ENERGY.', 'TENSION DETECTED.', 'SLIGHT FRICTION IN DISCUSSION.', 'STABLE CONNECTION.'",
  "birthday": "The extracted birthday (e.g. '2026-06-26') or 'Not specified'",
  "anniversary": "The extracted anniversary (e.g. '2026-06-18') or 'Not specified'",
  "values": "Values that seem important to them based on messages (e.g. honesty, reliability) or 'Not specified'",
  "loveLanguages": "Mention of love languages (e.g. Words of affirmation, Quality time) or 'Not specified'",
  "communicationStyle": "Overall style of their communication (e.g. Direct, Avoidant, Warm) or 'Not specified'",
  "conflictTriggers": "Conflict trigger patterns (what makes them upset/reactive) or 'Not specified'",
  "stressSigns": "Signs of stress visible in their language or 'Not specified'",
  "boundaries": "Expressed needs or boundaries or 'Not specified'",
  "supportPreferences": "How they prefer to be supported or comforted or 'Not specified'",
  "giftIdeas": "Extracted gift ideas or 'Not specified'",
  "giftFavourites": "Extracted favorites or likes or 'Not specified'",
  "giftDislikes": "Extracted dislikes or triggers or 'Not specified'",
  "personalNotes": "Any other key personal details or notes (e.g. 'doesnt like expensive things', 'prefers direct messaging') or 'Not specified'"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({
        temperature: typeof parsed.temperature === 'number' ? parsed.temperature : 5,
        temperatureLabel: parsed.temperatureLabel || "NEUTRAL",
        temperatureTagline: parsed.temperatureTagline || "STABLE.",
        birthday: parsed.birthday || "Not specified",
        anniversary: parsed.anniversary || "Not specified",
        values: parsed.values || "Not specified",
        loveLanguages: parsed.loveLanguages || "Not specified",
        communicationStyle: parsed.communicationStyle || "Not specified",
        conflictTriggers: parsed.conflictTriggers || "Not specified",
        stressSigns: parsed.stressSigns || "Not specified",
        boundaries: parsed.boundaries || "Not specified",
        supportPreferences: parsed.supportPreferences || "Not specified",
        giftIdeas: parsed.giftIdeas || "Not specified",
        giftFavourites: parsed.giftFavourites || "Not specified",
        giftDislikes: parsed.giftDislikes || "Not specified",
        personalNotes: parsed.personalNotes || "Not specified"
      });
    } catch (error) {
      console.warn("Gemini API error in generate-profile (resorting to heuristic backup):", error);
      try {
        const { messages, peerName, myName, peerId } = req.body;
        const fallback = getLocalProfileFallback(messages || [], peerName || "Peer", myName || "User", peerId || "");
        res.json(fallback);
      } catch (fallbackError) {
        console.error("Profile fallback failed:", fallbackError);
        res.status(500).json({ error: "Failed to generate profile" });
      }
    }
  });

  app.post("/api/push/send-message", async (req, res) => {
    try {
      const { recipientUserId, conversationId, senderName, body, messageId } = req.body || {};

      if (!recipientUserId || !conversationId || !senderName || !body) {
        return res.status(400).json({ error: "recipientUserId, conversationId, senderName, and body are required" });
      }

      const deliveryMessageId = typeof messageId === "string" && messageId.length > 0
        ? messageId
        : `${conversationId}-${Date.now()}`;

      const { firestore, messaging } = getFirebaseAdminServices();
      const userRef = firestore.doc(`users/${recipientUserId}`);
      const tokenCollectionSnap = await userRef.collection("fcmTokens").get();
      const collectionTokens = tokenCollectionSnap.docs
        .map((snap) => {
          const token = snap.get("token");
          const platform = snap.get("platform");
          const apnsToken = snap.get("apnsToken");
          const apnsEnvironment = snap.get("apnsEnvironment");
          return typeof token === "string" && token.length > 0
            ? {
                docId: snap.id,
                token,
                platform: typeof platform === "string" ? platform : null,
                apnsToken: typeof apnsToken === "string" ? apnsToken : null,
                apnsEnvironment: typeof apnsEnvironment === "string" ? apnsEnvironment : null,
              }
            : null;
        })
        .filter((entry): entry is {
          docId: string;
          token: string;
          platform: string | null;
          apnsToken: string | null;
          apnsEnvironment: string | null;
        } => !!entry);

      let tokenEntries = Array.from(
        new Map(collectionTokens.map((entry) => [entry.token, entry])).values(),
      );

      if (tokenEntries.length === 0) {
        const legacyUserSnap = await userRef.get();
        const legacyPushTokens = legacyUserSnap.get("pushTokens");
        const legacySingleToken = legacyUserSnap.get("pushToken");
        const fallbackTokens = Array.isArray(legacyPushTokens)
          ? legacyPushTokens.filter((token): token is string => typeof token === "string" && token.length > 0)
          : typeof legacySingleToken === "string" && legacySingleToken.length > 0
            ? [legacySingleToken]
            : [];

        if (fallbackTokens.length > 0) {
          console.log(`🔁 [PUSH DEBUG] Falling back to ${fallbackTokens.length} legacy token(s) on user document for ${recipientUserId}`);
          tokenEntries = fallbackTokens.map((token, index) => ({
            docId: `_legacy_${index}`,
            token,
            platform: null,
            apnsToken: null,
            apnsEnvironment: null,
          }));
        }
      }

      if (tokenEntries.length === 0) {
        console.log(`❌ [PUSH DEBUG] No FCM token found in users/${recipientUserId}/fcmTokens`);
        return res.json({ ok: true, sent: 0, reason: "no_tokens" });
      }

      console.log(`🔍 [PUSH DEBUG] Sending to user ${recipientUserId} (${tokenEntries.length} device token(s), APNs configured=${isApnsConfigured()})`);

      const notificationTitle = `Message from ${String(senderName)}`;
      let sentCount = 0;
      let failedCount = 0;
      const invalidTokens: Array<{ docId: string; token: string }> = [];
      const fcmFallbackEntries: typeof tokenEntries = [];

      for (const entry of tokenEntries) {
        const canUseDirectApns = isApnsConfigured() && entry.platform === "ios" && entry.apnsToken;

        if (canUseDirectApns) {
          try {
            console.log(`📤 [PUSH DEBUG] Sending direct APNs notification for ${entry.docId}...`);
            await sendApnsNotification({
              apnsToken: entry.apnsToken!,
              apnsEnvironment: entry.apnsEnvironment,
              conversationId: String(conversationId),
              messageId: deliveryMessageId,
              senderName: String(senderName),
              body: String(body),
            });
            sentCount += 1;
            console.log(`✅ [PUSH DEBUG] Direct APNs delivery succeeded for ${entry.docId}`);
            continue;
          } catch (error) {
            failedCount += 1;
            const message = error instanceof Error ? error.message : String(error);
            console.log(`❌ [PUSH DEBUG] Direct APNs delivery failed for ${entry.docId}: ${message}`);
            if (message.includes("BadDeviceToken") || message.includes("Unregistered")) {
              invalidTokens.push({ docId: entry.docId, token: entry.token });
            }
          }
        }

        fcmFallbackEntries.push(entry);
      }

      const fcmTokens = Array.from(
        new Map(fcmFallbackEntries.map((entry) => [entry.token, entry])).values(),
      );

      if (fcmTokens.length > 0) {
        const tokens = fcmTokens.map(({ token }) => token);
        console.log(`📤 [PUSH DEBUG] Sending ${tokens.length} FCM message(s)...`);
        const response = await messaging.sendEachForMulticast({
          tokens,
          data: {
            senderName: String(senderName),
            body: String(body),
            conversationId: String(conversationId),
            messageId: deliveryMessageId,
            click_action: "OPEN_CONVERSATION",
          },
          notification: {
            title: notificationTitle,
            body: String(body),
          },
          android: {
            priority: "high",
            notification: {
              channelId: "clickin_messages",
              defaultSound: true,
              defaultVibrateTimings: true,
              visibility: "public",
              tag: deliveryMessageId,
            },
          },
          apns: {
            headers: {
              "apns-priority": "10",
              "apns-push-type": "alert",
            },
            payload: {
              aps: {
                alert: {
                  title: notificationTitle,
                  body: String(body),
                },
                sound: "default",
                badge: 1,
                category: "OPEN_CONVERSATION",
                threadId: String(conversationId),
              },
              senderName: String(senderName),
              body: String(body),
              conversationId: String(conversationId),
              messageId: deliveryMessageId,
            },
          },
        });

        sentCount += response.successCount;
        failedCount += response.failureCount;
        console.log(`✅ [PUSH DEBUG] FCM response: ${response.successCount} sent, ${response.failureCount} failed`);
        response.responses.forEach((item, index) => {
          if (item.success) {
            console.log(`✅ [PUSH DEBUG] FCM token ${index} delivered successfully`);
            return;
          }

          const errorCode = item.error?.code || "unknown";
          const errorMessage = item.error?.message || "unknown error";
          console.log(`❌ [PUSH DEBUG] FCM token ${index} delivery failed: ${errorCode} - ${errorMessage}`);
        });

        invalidTokens.push(...response.responses
          .map((item, index) => {
            if (item.success) {
              return null;
            }

            const code = item.error?.code || "";
            const shouldDelete =
              code === "messaging/registration-token-not-registered" ||
              code === "messaging/invalid-registration-token";

            return shouldDelete ? fcmTokens[index] : null;
          })
          .filter((entry): entry is (typeof fcmTokens)[number] => !!entry));
      }

      if (invalidTokens.length > 0) {
        const batch = firestore.batch();
        for (const invalidToken of invalidTokens) {
          if (!invalidToken.docId.startsWith("_legacy_")) {
            console.log(`🗑️ [PUSH DEBUG] Removing invalid token doc users/${recipientUserId}/fcmTokens/${invalidToken.docId}`);
            batch.delete(userRef.collection("fcmTokens").doc(invalidToken.docId));
          }
        }
        await batch.commit();
      }

      res.json({
        ok: true,
        sent: sentCount,
        failed: failedCount,
      });
    } catch (error) {
      console.error("Push send failed:", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Unknown push send failure",
      });
    }
  });

  // Debug endpoint to check user's stored tokens
  app.get("/api/push/debug/tokens/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const { firestore } = getFirebaseAdminServices();
      const userRef = firestore.doc(`users/${userId}`);
      const [userSnap, tokenCollectionSnap] = await Promise.all([
        userRef.get(),
        userRef.collection("fcmTokens").get(),
      ]);
      const tokens = tokenCollectionSnap.docs.map((snap) => ({
        docId: snap.id,
        token: snap.get("token") || null,
        permission: snap.get("permission") || null,
        platform: snap.get("platform") || null,
        updatedAt: snap.get("updatedAt") || null,
      }));
      
      res.json({
        userId,
        tokenCount: tokens.filter((entry) => typeof entry.token === "string" && entry.token.length > 0).length,
        tokens,
        legacyPushTokens: userSnap.get("pushTokens") || null,
        legacyPushPermission: userSnap.get("pushPermission") || null,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(console.error);
