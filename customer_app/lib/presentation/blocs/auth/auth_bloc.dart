import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../core/error/failures.dart';
import '../../../core/push/push_service.dart';
import '../../../domain/usecases/usecases.dart';

abstract class AuthEvent extends Equatable {
  const AuthEvent();
  @override
  List<Object?> get props => [];
}

class AuthCheckRequested extends AuthEvent {}

class AuthLoginRequested extends AuthEvent {
  final String username;
  final String password;
  const AuthLoginRequested(this.username, this.password);
  @override
  List<Object?> get props => [username, password];
}

class AuthRegisterRequested extends AuthEvent {
  final String name;
  final String email;
  final String phone;
  final String username;
  final String password;
  final String? profileImage;
  const AuthRegisterRequested({
    required this.name,
    required this.email,
    required this.phone,
    required this.username,
    required this.password,
    this.profileImage,
  });
  @override
  List<Object?> get props => [name, email, phone, username, password, profileImage];
}

class AuthLogoutRequested extends AuthEvent {}

abstract class AuthState extends Equatable {
  const AuthState();
  @override
  List<Object?> get props => [];
}

class AuthInitial extends AuthState {}

class AuthLoading extends AuthState {}

class AuthAuthenticated extends AuthState {}

class AuthUnauthenticated extends AuthState {}

class AuthError extends AuthState {
  final String message;
  const AuthError(this.message);
  @override
  List<Object?> get props => [message];
}

class AuthBloc extends Bloc<AuthEvent, AuthState> {
  final Login login;
  final Register register;
  final Logout logout;
  final IsLoggedIn isLoggedIn;

  AuthBloc({required this.login, required this.register, required this.logout, required this.isLoggedIn}) : super(AuthInitial()) {
    on<AuthCheckRequested>(_onCheck);
    on<AuthLoginRequested>(_onLogin);
    on<AuthRegisterRequested>(_onRegister);
    on<AuthLogoutRequested>(_onLogout);
  }

  Future<void> _onCheck(AuthCheckRequested event, Emitter<AuthState> emit) async {
    final loggedIn = await isLoggedIn();
    if (loggedIn) await PushService.uploadToken('/customer/fcm-token');
    emit(loggedIn ? AuthAuthenticated() : AuthUnauthenticated());
  }

  Future<void> _onLogin(AuthLoginRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      await login(username: event.username, password: event.password);
      await PushService.uploadToken('/customer/fcm-token');
      emit(AuthAuthenticated());
    } on Failure catch (f) {
      emit(AuthError(f.message));
    } catch (e) {
      emit(AuthError('Login failed: ${e.toString()}'));
    }
  }

  Future<void> _onRegister(AuthRegisterRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      await register(
        name: event.name,
        email: event.email,
        phone: event.phone,
        username: event.username,
        password: event.password,
        profileImage: event.profileImage,
      );
      await login(username: event.username, password: event.password);
      await PushService.uploadToken('/customer/fcm-token');
      emit(AuthAuthenticated());
    } on Failure catch (f) {
      emit(AuthError(f.message));
    } catch (e) {
      emit(AuthError('Registration failed: ${e.toString()}'));
    }
  }

  Future<void> _onLogout(AuthLogoutRequested event, Emitter<AuthState> emit) async {
    await logout();
    emit(AuthUnauthenticated());
  }
}
