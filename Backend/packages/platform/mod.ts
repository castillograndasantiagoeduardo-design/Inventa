/**
 * mod.ts — Punto de entrada de @inventa/platform.
 *
 * Exportará los adaptadores técnicos sin lógica de negocio:
 *   - jwt/       → implementa el port TokenService (firma/verifica JWT)
 *   - hashing/   → implementa el port PasswordHasher (Argon2 o bcrypt)
 *   - totp/      → implementa el port TotpService (autenticación de dos factores)
 *   - mailer/    → implementa el port Mailer (recuperación de contraseña)
 *   - logger/    → logger estructurado (no usa console.log en producción)
 *   - rate-limit/ → implementa conteo de intentos por IP/email
 *   - config/    → variables de entorno validadas con Zod al arrancar
 *
 * REGLA: este paquete no contiene reglas de negocio. Solo "fontanería"
 * técnica. Si aquí aparece una regla de Inventa, está en el lugar equivocado.
 */
export * from './src/hashing/argon2-password-hasher.ts';
export * from './src/jwt/jwt-token-service.ts';
export * from './src/totp/totp-service.ts';
export * from './src/mailer/mailer.ts';
export * from './src/mailer/gmail-mailer.ts';
export * from './src/crypto/reset-crypto.ts';
export * from './src/asistente/mcp-http-client.ts';
export * from './src/asistente/asistente-system-prompt.ts';
export * from './src/asistente/gemini-asistente.service.ts';
export * from './src/jwt/jwt-cuenta-token-service.ts';
export * from './src/pagos/pasarela-simulada.ts';
export * from './src/riesgo/mock-central-riesgo.adapter.ts';
export * from './src/riesgo/mock-pagare-electronico.adapter.ts';
export * from './src/dian/mock-dian.service.ts';
