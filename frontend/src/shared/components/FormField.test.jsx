import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import FormField from './FormField.jsx';
import { indianMobile, required, rules } from '../validation/validators.js';

// A small form built the way every module form will be: React Hook Form + FormField + JS validators.
function QuickRegisterForm({ onSave }) {
  const { register, handleSubmit, formState: { errors } } = useForm({ mode: 'onSubmit' });
  return (
    <form onSubmit={handleSubmit(onSave)} noValidate>
      <FormField label="Name" error={errors.name} {...register('name', { validate: rules(required('Name')) })} />
      <FormField label="Mobile" hint="WhatsApp number" error={errors.phone}
        {...register('phone', { validate: rules(required('Mobile'), indianMobile()) })} />
      <button type="submit">Save</button>
    </form>
  );
}

describe('FormField + React Hook Form + validators', () => {
  it('shows plain-word errors and blocks saving', async () => {
    const onSave = vi.fn();
    render(<QuickRegisterForm onSave={onSave} />);
    await userEvent.type(screen.getByLabelText('Mobile'), '12345');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText(/10-digit mobile number/)).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves when the values are right', async () => {
    const onSave = vi.fn();
    render(<QuickRegisterForm onSave={onSave} />);
    expect(screen.getByText('WhatsApp number')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Kavya');
    await userEvent.type(screen.getByLabelText('Mobile'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ name: 'Kavya', phone: '9876543210' }, expect.anything());
  });
});
