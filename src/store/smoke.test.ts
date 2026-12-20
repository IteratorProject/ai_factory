import { useFactory } from './store';
test('store navigates', () => {
  useFactory.getState().navigate({ name: 'new' });
  expect(useFactory.getState().route.name).toBe('new');
});
