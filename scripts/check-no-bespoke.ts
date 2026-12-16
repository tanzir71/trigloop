import { checkRepo } from './policy'
const errors = checkRepo()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else console.log('Manifest-driven UI checks passed')
