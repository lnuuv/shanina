import { describe, expect, it } from 'vitest';
import config from '../../vercel.json';

describe('Vercel deployment', () => {
  it('does not select the legacy Next.js framework', () => {
    expect(config.framework).toBeNull();
  });
  it('uses the checked-in dependency lockfile', () => {
    expect(config.installCommand).toBe('bun install --frozen-lockfile');
  });
  it('builds the migrated server application', () => {
    expect(config.buildCommand).toBe('bun run build');
  });
});