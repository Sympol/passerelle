import { PhoneFieldNational, type PhoneFieldNationalProps } from './variants/PhoneFieldNational.js';

/**
 * A phone number field: the calling code inside the well, the digits grouped as people read them.
 * `onValueChange` receives the digits only.
 */
export function PasPhoneField(props: PhoneFieldNationalProps) {
  return <PhoneFieldNational {...props} />;
}
