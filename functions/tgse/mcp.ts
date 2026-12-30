import { handleTgseMcp } from '../../src/lib/tgse/mcp.ts'

export const onRequest: PagesFunction = (context) => handleTgseMcp(context.request)
