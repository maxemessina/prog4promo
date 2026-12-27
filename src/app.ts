import path from 'path';
import express from 'express';
import helmet from 'helmet';

import config from './config';
import { endpointGraphql } from './graphql/endpoint';
import { rutaNoEncontrada, manejadorErrores } from './middleware/errores';
import adminRoutes from './routes/admin.routes';

const app = express();

// Se incorporan cabeceras de seguridad para proteger la aplicación y restringir la ejecución de contenido no autorizado.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: null,
    },
  },
}));

app.post(
  '/graphql',
  express.json({ limit: '100kb' }),
  express.urlencoded({ extended: true, limit: '100kb' }),
  express.raw({ type: () => true, limit: '100kb' }),
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Archivos subidos por el panel de administración.
app.use('/uploads', express.static(config.uploadsDir));

// Sitio web estático
app.get('/barra.html', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});
app.use(express.static(path.join(__dirname, 'public')));

// --- API --------------------------------------------------------------------
app.post('/graphql', endpointGraphql);

app.get('/api/salud', (_req, res) => {
  res.json({ ok: true, servicio: 'cafeteria-origen', hora: new Date().toISOString() });
});

app.use('/api/admin', adminRoutes);
app.use('/api', rutaNoEncontrada);

app.use(manejadorErrores);

export default app;
