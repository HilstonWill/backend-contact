import express from "express";
import cors from "cors";
import nodemailer from "nodemailer";

const app = express();

const allowedOrigins = (process.env.ALLOWED_ORIGIN || "*")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  },
}));
app.use(express.json({ limit: "256kb" }));

function validEmail(value = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeEmailAddress(value = "") {
  const raw = String(value).trim();
  const match = raw.match(/<([^>]+)>/);
  return match ? match[1].trim() : raw;
}

function ownerHtml({ nombre, correo, mensaje }) {
  return `
    <div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6">
      <h2>Nuevo mensaje de contacto</h2>
      <p><strong>Nombre:</strong> ${nombre}</p>
      <p><strong>Correo:</strong> ${correo}</p>
      <p><strong>Mensaje:</strong></p>
      <p style="white-space:pre-wrap">${mensaje}</p>
    </div>
  `;
}

function autoReplyHtml({ nombre }) {
  return `
    <div style="margin:0;background:#f3f6fb;padding:28px 14px;font-family:Arial,sans-serif;color:#1f2937;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;">
        <tr>
          <td style="background:#1d4ed8;padding:22px 26px;color:#ffffff;">
            <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.9;">Hilston Will</div>
            <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;font-weight:600;">Mensaje recibido</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:26px;line-height:1.7;font-size:15px;">
            <p style="margin:0 0 14px;">Hola ${nombre},</p>
            <p style="margin:0 0 14px;">Recibí correctamente tu mensaje. Gracias por contactarme.</p>
            <p style="margin:0 0 20px;">Te responderé por este mismo medio lo antes posible.</p>
            <div style="border-top:1px solid #e5e7eb;padding-top:16px;color:#64748b;font-size:13px;">
              Saludos,<br><strong style="color:#1f2937;">Hilston Will</strong>
            </div>
          </td>
        </tr>
      </table>
    </div>
  `;
}

app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "backend-contact" });
});

app.post("/api/contact", async (req, res) => {
  try {
    const { nombre = "", correo = "", mensaje = "", trap = "" } = req.body || {};

    if (trap) return res.status(200).json({ ok: true });

    if (!correo || !mensaje) {
      return res.status(400).json({
        ok: false,
        message: "El correo y el mensaje son obligatorios.",
      });
    }

    if (!validEmail(correo)) {
      return res.status(400).json({ ok: false, message: "Correo no valido." });
    }

    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = Number(process.env.SMTP_PORT || 587);
    const smtpSecure = String(process.env.SMTP_SECURE || "false") === "true";
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const toEmail = process.env.CONTACT_TO_EMAIL || smtpUser;
    const fromEmail = normalizeEmailAddress(process.env.CONTACT_FROM_EMAIL || smtpUser);
    const autoReplyEnabled = String(process.env.AUTO_REPLY_ENABLED || "false") === "true";

    if (!smtpHost || !smtpUser || !smtpPass || !fromEmail || !toEmail) {
      return res.status(500).json({
        ok: false,
        message: "Faltan variables SMTP en el servidor.",
      });
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: { user: smtpUser, pass: smtpPass },
    });

    const cleanNombre = String(nombre).trim() || "No especificado";
    const cleanCorreo = String(correo).trim();
    const cleanMensaje = String(mensaje).trim();
    const safeNombre = escapeHtml(cleanNombre);
    const safeCorreo = escapeHtml(cleanCorreo);
    const safeMensaje = escapeHtml(cleanMensaje);

    await transporter.sendMail({
      from: { name: "Hilston Will", address: fromEmail },
      to: toEmail,
      replyTo: cleanCorreo,
      subject: "Nuevo mensaje de contacto",
      text: `Nuevo mensaje de contacto

Nombre: ${cleanNombre}
Correo: ${cleanCorreo}

Mensaje:
${cleanMensaje}`,
      html: ownerHtml({ nombre: safeNombre, correo: safeCorreo, mensaje: safeMensaje }),
    });

    if (autoReplyEnabled) {
      await transporter.sendMail({
        from: { name: "Hilston Will", address: fromEmail },
        to: cleanCorreo,
        subject: "Confirmación de recepción de tu mensaje",
        text: `Hola ${cleanNombre},

Recibí correctamente tu mensaje. Gracias por contactarme.
Te responderé por este mismo medio lo antes posible.

Saludos,
Hilston Will`,
        html: autoReplyHtml({ nombre: safeNombre }),
      });
    }

    return res.status(200).json({
      ok: true,
      message: "Mensaje enviado correctamente.",
    });
  } catch (error) {
    console.error("Error al enviar correo:", error);
    return res.status(500).json({
      ok: false,
      message: "No se pudo enviar el mensaje.",
    });
  }
});

export default app;
