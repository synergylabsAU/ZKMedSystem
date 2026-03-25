// functions/index.js
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const nodemailer = require("nodemailer");
require("dotenv").config(); // read .env if present

if (!admin.apps.length) admin.initializeApp();

const REGION = "australia-southeast1";

// ----- SMTP: prefer .env, fallback to legacy functions.config() -----
const SMTP_USER = process.env.SMTP_USER || functions.config()?.smtp?.user;
const SMTP_PASS = process.env.SMTP_PASS || functions.config()?.smtp?.pass;

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

function isTrue(x) { return x === true || x === "true"; }
function normalizeAddr(a) {
  const s = (a || "").toString().trim().toLowerCase();
  return s.startsWith("0x") && s.length === 42 ? s : "";
}

// Allow if EITHER custom claim or allowlisted wallet
async function assertAdmin(context, actorWallet) {
  const viaClaim = !!(context?.auth?.token?.isAdmin);
  const addr = normalizeAddr(actorWallet);

  let viaWallet = false;
  if (addr) {
    const snap = await admin.firestore().doc(`adminWallets/${addr}`).get();
    viaWallet = snap.exists && isTrue(snap.data()?.active);
  }

  if (!viaClaim && !viaWallet) {
    throw new functions.https.HttpsError("permission-denied", "Only admins can perform this action.");
  }
  return {
    viaClaim,
    viaWallet,
    adminUid: context?.auth?.uid || null,
    adminWallet: viaWallet ? addr : null,
  };
}

/**
 * Approve org (admin only)
 * data: { orgId, email, wallet, name, roles, actorWallet }
 */
exports.approveOrg = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 60, memory: "256MB" })
  .https.onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in required.");

    const { orgId, email, wallet, name, roles, actorWallet } = data || {};
    if (!orgId || !email || !wallet) {
      throw new functions.https.HttpsError("invalid-argument", "Missing orgId, email, or wallet.");
    }

    const adminCtx = await assertAdmin(context, actorWallet);

    // Create or get user
    let user, tempPass = null;
    try {
      user = await admin.auth().getUserByEmail(email);
    } catch {
      tempPass = Math.random().toString(36).slice(-10) + "A1!";
      user = await admin.auth().createUser({
        email, password: tempPass, displayName: name || email, emailVerified: false,
      });
    }

    // Custom claims for contact
    await admin.auth().setCustomUserClaims(user.uid, {
      isApproved: true, isAdmin: false, roles: roles || {},
    });

    // users/{uid}
    await admin.firestore().doc(`users/${user.uid}`).set({
      orgId, email, wallet, roles: roles || {}, isOrgAdmin: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      approvedBy: adminCtx.adminWallet || adminCtx.adminUid || "unknown",
      approvedByType: adminCtx.viaWallet ? "wallet" : "uid",
    }, { merge: true });

    // orgs/{orgId}
    await admin.firestore().doc(`orgs/${orgId}`).set({
      status: "approved",
      approvedAt: admin.firestore.FieldValue.serverTimestamp(),
      approvedBy: adminCtx.adminWallet || adminCtx.adminUid || "unknown",
      approvedByType: adminCtx.viaWallet ? "wallet" : "uid",
    }, { merge: true });

    // Email
    if (!SMTP_USER || !SMTP_PASS) {
      console.warn("SMTP not configured; skipping email.");
    } else {
      const resetLink = await admin.auth().generatePasswordResetLink(email);
      const html = `
        <p>Hi ${name || ""},</p>
        <p>Your organization has been <b>approved</b> for ACTMeds Portal access.</p>
        ${tempPass ? `<p><b>Temporary Password:</b> ${tempPass}</p>` : `<p>You can log in with your existing account.</p>`}
        <p>Please set your password here: <a href="${resetLink}">Reset Password</a></p>
        <p><b>Wallet:</b> ${wallet}</p>
        <p>Regards,<br/>ACT Health</p>
      `;
      await transporter.sendMail({
        to: email,
        from: SMTP_USER,
        subject: "ACTMeds Portal Access Approved",
        html,
      });
    }

    return {
      ok: true,
      uid: user.uid,
      approvedBy: adminCtx.adminWallet || adminCtx.adminUid || "unknown",
      approvedByType: adminCtx.viaWallet ? "wallet" : "uid",
      createdNewUser: !!tempPass,
    };
  });

/**
 * Reject org (admin only)
 * data: { orgId, actorWallet }
 */
exports.rejectOrg = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 30, memory: "128MB" })
  .https.onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in required.");
    const { orgId, actorWallet } = data || {};
    if (!orgId) throw new functions.https.HttpsError("invalid-argument", "orgId required.");

    const adminCtx = await assertAdmin(context, actorWallet);

    await admin.firestore().doc(`orgs/${orgId}`).set({
      status: "rejected",
      approvedAt: admin.firestore.FieldValue.serverTimestamp(),
      approvedBy: adminCtx.adminWallet || adminCtx.adminUid || "unknown",
      approvedByType: adminCtx.viaWallet ? "wallet" : "uid",
    }, { merge: true });

    return { ok: true };
  });
