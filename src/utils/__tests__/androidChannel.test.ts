import { expect, it } from 'vitest';
import { androidChannelMatches } from '../updates';

it('keeps Android production and beta feeds separate', () => {
  const stable = { tag_name: 'v1.0.22', prerelease: false };
  const beta = { tag_name: 'android-beta-v1.0.23', prerelease: true };
  expect(androidChannelMatches(stable, false)).toBe(true);
  expect(androidChannelMatches(stable, true)).toBe(false);
  expect(androidChannelMatches(beta, true)).toBe(true);
  expect(androidChannelMatches(beta, false)).toBe(false);
  expect(androidChannelMatches({ ...beta, prerelease: false }, false)).toBe(false);
  expect(androidChannelMatches({ tag_name: 'windows-beta-v2', prerelease: true }, true)).toBe(false);
});
