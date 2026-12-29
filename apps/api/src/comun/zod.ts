import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** Rechaza lo que no cumpla el esquema, incluidos los campos de más. */
export const segun = <T extends z.ZodType>(esquema: T): PipeTransform<unknown, z.output<T>> => ({
  transform(valor) {
    const { success, data, error } = esquema.safeParse(valor);
    if (success) return data;
    throw new BadRequestException({
      message: 'Revisa los datos',
      campos: error.issues.map(({ path, message }) => ({ campo: path.join('.'), message })),
    });
  },
});
