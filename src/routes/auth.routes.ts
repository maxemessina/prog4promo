import express from "express";
import * as usuarios from "../services/usuarios.service";
import {
  crearSesion,
  destruirSesion,
  obtenerSesion,
  verificarCsrf,
} from "../middleware/sesion";

import {
  loginPermitido,
  registrarFalloLogin,
} from "../services/login-rate-limit.service";

const router = express.Router();




/**
 * Inicio de sesión.
 *
 * FALLAS:
 *  - Inyección SQL en la verificación de credenciales (ver usuarios.service).
 *  - Contraseñas almacenadas en texto plano.
 *  - Mensajes de error que distinguen "usuario inexistente" de "contraseña
 *    incorrecta" → enumeración de usuarios.
 *  - El identificador de sesión no se regenera (fijación de sesión).
 */
router.post("/login", verificarCsrf, async (req, res, next) => {
  try {
    const { username, password } = req.body || {};

    if (!username || !password) {
  return res.status(400).json({ error: "Falta usuario o contraseña." });
}

const ip = req.ip || "desconocida";

if (!loginPermitido(ip, username)) {
  return res.status(429).json({
    error: "Demasiados intentos. Intentá nuevamente más tarde.",
  });
}

    // La verificación de credenciales es la consulta concatenada (SQLi).
    const usuario = await usuarios.autenticar(username, password);

    if (!usuario) {
  registrarFalloLogin(ip, username);

  return res.status(401).json({
    error: "Usuario o contraseña incorrectos.",
  });
}
    crearSesion(req, res, {
      id: usuario.id,
      username: usuario.username,
      rol: usuario.rol,
      nombre: usuario.nombre,
    });

    res.json({
      mensaje: `¡Bienvenido, ${usuario.nombre}!`,
      usuario: {
        id: usuario.id,
        username: usuario.username,
        rol: usuario.rol,
        nombre: usuario.nombre,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Cierre de sesión.
 *
 * FALLA: sólo borra la cookie del navegador. La sesión sigue existiendo en el
 * servidor, así que con la cookie robada se puede seguir usando.
 */
router.post("/logout", verificarCsrf, (req, res) => {
  destruirSesion(req);
  res.clearCookie("sid", { path: "/" });
  res.json({ mensaje: "Sesión cerrada." });
});

/** Devuelve el usuario de la sesión actual. */
router.get("/yo", (req, res) => {
  const sesion = obtenerSesion(req);
  if (!sesion) {
    return res.status(401).json({ error: "Necesitás iniciar sesión." });
  }
  res.json({ usuario: sesion.usuario });
});

export default router;