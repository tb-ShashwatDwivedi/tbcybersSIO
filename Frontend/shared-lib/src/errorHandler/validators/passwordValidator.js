import {
  PASSWORD_MIN_LENGTH,
  isPasswordComplexityValid,
} from '../../utils/passwordPolicy';

export function passwordValidator(password, minLength = PASSWORD_MIN_LENGTH) {
  if (password.length < minLength) {
    throw new Error('PASSWORD_TOO_SHORT');
  }

  if (!isPasswordComplexityValid(password)) {
    throw new Error('PASSWORD_WEAK');
  }

  return true;
}
  