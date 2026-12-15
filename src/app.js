import express from "express";
import cors from "cors";
import nodemailer from "nodemailer";

const app = express();

const allowedOrigins = (process.env.ALLOWED_ORIGIN || "*")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes("*")) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"));
    },
  })
);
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
  const candidate = match ? match[1].trim() : raw;
  return candidate;
}

const emailPattern =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='320' viewBox='0 0 1200 320'%3E%3Cg fill='none' stroke='%231d4ed8' stroke-opacity='.2' stroke-width='1'%3E%3Cpath d='M0 80h1200M0 160h1200M0 240h1200'/%3E%3Cpath d='M120 0v320M240 0v320M360 0v320M480 0v320M600 0v320M720 0v320M840 0v320M960 0v320M1080 0v320'/%3E%3C/g%3E%3Cg fill='%232563eb' fill-opacity='.2'%3E%3Ccircle cx='170' cy='90' r='6'/%3E%3Ccircle cx='410' cy='170' r='6'/%3E%3Ccircle cx='690' cy='120' r='6'/%3E%3Ccircle cx='980' cy='210' r='6'/%3E%3C/g%3E%3C/svg%3E";

function ownerEmailHtml({
  nombre,
  correo,
  mensaje,
  portfolioUrl,
}) {
  return `
  <div style="background:#eef2ff;padding:28px 12px;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
    <div style="max-width:700px;margin:0 auto 12px auto;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,.12);">
      <div style="padding:24px;background:
        linear-gradient(135deg, rgba(255,255,255,.92), rgba(219,234,254,.92)),
        url('${emailPattern}') center/cover no-repeat;
        color:#0f172a;">
        <div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.8;margin-bottom:8px;">Formulario Web</div>
        <h1 style="margin:0;font-size:22px;line-height:1.3;">Panel de Contacto</h1>
      </div>
    </div>
    <div style="max-width:700px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;box-shadow:0 20px 50px rgba(2,6,23,.35);">
      <div style="padding:20px 24px;background:linear-gradient(135deg,#0f172a,#1d4ed8);color:#ffffff;">
        <div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.9;margin-bottom:8px;">Contacto Web</div>
        <h2 style="margin:0;font-size:23px;line-height:1.3;">Nuevo mensaje recibido</h2>
        <p style="margin:8px 0 0 0;font-size:14px;opacity:.9;">Se registro una nueva solicitud desde el formulario de contacto.</p>
      </div>
      <div style="padding:22px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
          <tr>
            <td style="padding:10px 12px;border:1px solid #e5e7eb;border-radius:10px;background:#f8fafc;font-size:14px;">
              <div style="font-size:12px;color:#475569;margin-bottom:4px;">Nombre</div>
              <strong>${nombre}</strong>
            </td>
            <td style="width:10px;"></td>
            <td style="padding:10px 12px;border:1px solid #e5e7eb;border-radius:10px;background:#f8fafc;font-size:14px;">
              <div style="font-size:12px;color:#475569;margin-bottom:4px;">Correo</div>
              <a href="mailto:${correo}" style="color:#1d4ed8;text-decoration:none;font-weight:600;">${correo}</a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 8px 0;font-size:13px;color:#475569;text-transform:uppercase;letter-spacing:.08em;">Mensaje</p>
        <div style="background:#f8fafc;border:1px solid #dbe3ef;border-radius:12px;padding:14px;line-height:1.6;font-size:15px;">
          ${mensaje}
        </div>
        <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;">
          <a href="mailto:${correo}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 14px;border-radius:10px;font-weight:600;">Abrir respuesta en correo</a>
          <a href="${portfolioUrl}" style="display:inline-block;background:#ffffff;color:#0f172a;text-decoration:none;padding:10px 14px;border-radius:10px;font-weight:600;border:1px solid #cbd5e1;">Revisar sitio</a>
        </div>
      </div>
    </div>
  </div>
  `;
}

function autoReplyHtml({ nombre, mensaje, portfolioUrl }) {
  // Diseño con tablas y colores sólidos (sin degradados, imágenes incrustadas
  // ni fondos): se ve bien en cualquier cliente y no activa filtros de spam.
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#eef2f7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #dde3ec;border-radius:12px;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
        <tr><td style="background:#0f2a5c;border-radius:12px 12px 0 0;padding:22px 28px;">
          <div style="font-size:13px;color:#bcd0f5;">Hilston Will · Desarrollador de software</div>
          <div style="font-size:22px;font-weight:bold;color:#ffffff;margin-top:6px;">Recibí tu mensaje</div>
        </td></tr>
        <tr><td style="padding:26px 28px 8px 28px;font-size:15px;line-height:1.65;">
          <p style="margin:0 0 14px 0;">Hola${nombre ? " " + nombre : ""}:</p>
          <p style="margin:0 0 18px 0;">Gracias por escribirme. Leeré tu mensaje y te responderé personalmente en las próximas 24 horas.</p>
          <p style="margin:0 0 6px 0;font-size:13px;color:#6b7280;">Tu mensaje</p>
          <div style="margin:0 0 20px 0;padding:12px 16px;background:#f3f6fb;border-left:4px solid #2563eb;border-radius:4px;color:#374151;">${mensaje}</div>
          <p style="margin:0 0 22px 0;">Si quieres añadir algo, solo responde a este correo.</p>
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#2563eb;border-radius:8px;">
            <a href="${portfolioUrl}" style="display:inline-block;padding:11px 20px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">Ver mis proyectos</a>
          </td></tr></table>
        </td></tr>
        <tr><td style="padding:22px 28px 26px 28px;font-size:14px;color:#4b5563;">
          Saludos,<br/><strong style="color:#1f2937;">Hilston Will</strong>
        </td></tr>
      </table>
      <p style="max-width:600px;margin:14px auto 0 auto;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#8a94a6;">Recibes este correo porque enviaste un mensaje desde el formulario de contacto de mi portafolio.</p>
    </td></tr>
  </table>
</body>
</html>`;
}

app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "backend-contact" });
});

app.post("/api/contact", async (req, res) => {
  try {
    const { nombre = "", correo = "", mensaje = "", trap = "" } = req.body || {};

    if (trap) return res.status(200).json({ ok: true });

    if (!correo || !mensaje) {
      return res
        .status(400)
        .json({ ok: false, message: "El correo y el mensaje son obligatorios." });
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
    const portfolioUrl = process.env.PORTFOLIO_URL || "https://hilston-will.netlify.app";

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
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const cleanNombre = String(nombre).trim() || "No especificado";
    const cleanCorreo = String(correo).trim();
    const cleanMensaje = String(mensaje).trim();
    const safeNombre = escapeHtml(cleanNombre);
    const safeCorreo = escapeHtml(cleanCorreo);
    const safeMensaje = escapeHtml(cleanMensaje).replace(/\n/g, "<br/>");

    await transporter.sendMail({
      from: { name: "Hilston Developer", address: fromEmail },
      to: toEmail,
      replyTo: cleanCorreo,
      subject: `Nuevo contacto: ${cleanNombre}`,
      text: `Nombre: ${cleanNombre}\nCorreo: ${cleanCorreo}\n\nMensaje:\n${cleanMensaje}`,
      html: ownerEmailHtml({
        nombre: safeNombre,
        correo: safeCorreo,
        mensaje: safeMensaje,
        portfolioUrl: escapeHtml(portfolioUrl),
      }),
    });

    if (autoReplyEnabled) {
      // Un fallo en la confirmación no debe hacer fallar el envío principal.
      try {
        await transporter.sendMail({
          from: { name: "Hilston Will", address: fromEmail },
          to: cleanCorreo,
          replyTo: toEmail,
          subject: `Recibí tu mensaje, ${cleanNombre === "No especificado" ? "gracias" : cleanNombre}`,
          text: `Hola${cleanNombre === "No especificado" ? "" : " " + cleanNombre}:\n\nRecibí tu mensaje y te responderé personalmente en las próximas 24 horas.\n\nEsto fue lo que me escribiste:\n\n${cleanMensaje}\n\nSi quieres añadir algo, solo responde a este correo.\nMientras tanto, puedes ver mis proyectos en ${portfolioUrl}\n\nSaludos,\nHilston Will`,
          html: autoReplyHtml({
            nombre: cleanNombre === "No especificado" ? "" : safeNombre,
            mensaje: safeMensaje,
            portfolioUrl: escapeHtml(portfolioUrl),
          }),
          headers: { "Auto-Submitted": "auto-replied" },
        });
      } catch (err) {
        console.error("Error enviando la confirmación:", err);
      }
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

