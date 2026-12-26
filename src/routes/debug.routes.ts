import express from 'express';
import { requiereSesion, requiereRol } from '../middleware/auth';
import { obtenerDiagnostico } from '../services/diagnostico.service';

const router = express.Router();

router.use(requiereSesion);
router.use(requiereRol('admin'));

// Se muestra únicamente información general del servidor, sin exponer datos sensibles.
router.get('/', (req, res) => {
  res.json(obtenerDiagnostico());
});

export default router;