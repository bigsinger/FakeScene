import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import { backupSchema } from '../src/domain/model'
writeFileSync(
  'docs/project-v2.schema.json',
  JSON.stringify(z.toJSONSchema(backupSchema, { reused: 'ref' }), null, 2) + '\n',
)
