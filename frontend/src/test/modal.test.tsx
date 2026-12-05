import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Modal } from '../components/common/Modal';

const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
});
const close = vi.fn(function (this: HTMLDialogElement) {
  this.removeAttribute('open');
});
vi.stubGlobal('HTMLDialogElement', HTMLDialogElement);
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  configurable: true,
  value: showModal,
});
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close });
afterEach(() => vi.clearAllMocks());

it('opens only the requested dialog and removes its controls when dismissed', () => {
  const onClose = vi.fn();
  const view = render(
    <Modal open={false} title="Indicators" onClose={onClose}>
      <input aria-label="Period" />
    </Modal>,
  );
  expect(screen.queryByLabelText('Period')).not.toBeInTheDocument();
  view.rerender(
    <Modal open title="Indicators" onClose={onClose}>
      <input aria-label="Period" />
    </Modal>,
  );
  expect(screen.getByRole('dialog', { name: 'Indicators' })).toHaveAttribute('open');
  fireEvent.click(screen.getByRole('button', { name: 'Close Indicators' }));
  expect(onClose).toHaveBeenCalledOnce();
  view.rerender(
    <Modal open={false} title="Indicators" onClose={onClose}>
      <input aria-label="Period" />
    </Modal>,
  );
  expect(screen.queryByLabelText('Period')).not.toBeInTheDocument();
  expect(close).toHaveBeenCalledOnce();
});

it('requests dismissal on native Escape cancellation', () => {
  const onClose = vi.fn();
  render(
    <Modal open title="Symbol search" onClose={onClose}>
      Search
    </Modal>,
  );
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true }));
  expect(onClose).toHaveBeenCalledOnce();
});
