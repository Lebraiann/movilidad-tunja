import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';

/** La documentación sale de los mismos esquemas que validan. */
export function Documentar(resumen: string, cuerpo?: z.ZodType) {
  const operacion = ApiOperation({ summary: resumen });
  if (!cuerpo) return operacion;
  const schema = z.toJSONSchema(cuerpo, { target: 'openapi-3.0', io: 'input' }) as object;
  return applyDecorators(operacion, ApiBody({ schema }));
}
