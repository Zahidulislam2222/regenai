import raw from './account.json';

export type AddressField = keyof typeof raw.addresses.fields;
export type AddressFieldRule = {
  label: string; autoComplete: string; maxLength: number; required: boolean; hint?: string; pattern?: string;
};

export const accountCopy = raw;
export const addressFields = Object.entries(raw.addresses.fields) as [AddressField, AddressFieldRule][];
