import { z } from 'zod'

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'El usuario es obligatorio.')
    .max(50, 'El usuario no puede superar 50 caracteres.'),
  password: z.string().min(1, 'La contraseña es obligatoria.'),
})
