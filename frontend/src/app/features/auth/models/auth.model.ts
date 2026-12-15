export interface Credentials {
  email: string;
  password: string;
}

export interface CoordinatorSignup extends Credentials {
  name: string;
  phone: string;
}

export interface AuthResponse {
  accessToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    mustChangePassword: boolean;
  };
}
