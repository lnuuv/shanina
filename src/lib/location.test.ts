import {describe,it,expect} from 'vitest';
import {validLocationUrl,validCoordinates} from './location';
describe('company location',()=>{
 it('accepts the exact provided Google Maps destination',()=>{expect(validLocationUrl('https://maps.app.goo.gl/WdHwRDGYVAdhZ8GN7')).toBe(true);expect(validLocationUrl('https://maps.app.goo.gl.evil.example/location')).toBe(false);expect(validLocationUrl('javascript:alert(1)')).toBe(false)});
 it('accepts the resolved coordinates and rejects out-of-range values',()=>{expect(validCoordinates('31.9752645, 35.9507701')).toBe(true);expect(validCoordinates('91, 35')).toBe(false);expect(validCoordinates('31, 181')).toBe(false);expect(validCoordinates('not coordinates')).toBe(false)});
});
