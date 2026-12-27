import express from 'express';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

import config from '../config';
import { requiereSesion, requiereRol } from '../middleware/auth';
import { verificarCsrf } from '../middleware/sesion';

const router = express.Router();
const MAX_UPLOAD_BYTES = 700 * 1024;
const MIME_POR_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function detectarMimeImagen(buffer: Buffer): string | null {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
  ) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Única ruta administrativa REST conservada: subida de imágenes del panel.
 * Requiere sesión, rol admin, token CSRF y validación de tipo y tamaño.
 */
router.use(requiereSesion);
router.use(requiereRol('admin'));

router.post(
  '/imagenes',
  express.json({ limit: '8mb' }),
  verificarCsrf,
  (req, res, next) => {
    try {
      const { nombre, contenidoBase64 } = req.body || {};

      if (
        typeof nombre !== 'string' ||
        typeof contenidoBase64 !== 'string' ||
        !nombre.trim() ||
        !contenidoBase64
      ) {
        return res.status(400).json({ error: 'Falta el archivo.' });
      }

      const extension = path.extname(nombre).toLowerCase();
      const mimeEsperado = Object.prototype.hasOwnProperty.call(MIME_POR_EXTENSION, extension)
        ? MIME_POR_EXTENSION[extension]
        : undefined;
      if (!mimeEsperado) {
        return res.status(400).json({ error: 'Sólo se permiten imágenes PNG, JPG y WebP.' });
      }

      const maxBase64Length = Math.ceil(MAX_UPLOAD_BYTES / 3) * 4;
      if (contenidoBase64.length > maxBase64Length) {
        return res.status(413).json({ error: 'El archivo supera el tamaño máximo de 700 KB.' });
      }

      const buffer = Buffer.from(contenidoBase64, 'base64');
      if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ error: 'El archivo supera el tamaño máximo de 700 KB o está vacío.' });
      }
      if (detectarMimeImagen(buffer) !== mimeEsperado) {
        return res.status(400).json({ error: 'El contenido del archivo no coincide con su extensión.' });
      }

      fs.mkdirSync(config.uploadsDir, { recursive: true });

      const nombreGenerado = `${randomUUID()}${extension}`;
      const destino = path.join(config.uploadsDir, nombreGenerado);
      fs.writeFileSync(destino, buffer);

      res.json({
        mensaje: 'Archivo subido.',
        url: `/uploads/${nombreGenerado}`,
        bytes: buffer.length,
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
