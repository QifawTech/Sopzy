import 'package:equatable/equatable.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/error/failures.dart';
import '../../push_service.dart';
import '../../data/datasources/datasource.dart';
import '../../data/models/models.dart';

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
  final String name, email, phone, username, password;
  final String? vehicleType, vehicleName, profileImage;
  final String? aadharNumber, aadharImage;
  final String? drivingLicenseNumber, drivingLicenseImage;
  final String? referralCode;
  const AuthRegisterRequested({
    required this.name, required this.email, required this.phone,
    required this.username, required this.password,
    this.vehicleType, this.vehicleName, this.profileImage,
    this.aadharNumber, this.aadharImage,
    this.drivingLicenseNumber, this.drivingLicenseImage,
    this.referralCode,
  });
  @override
  List<Object?> get props => [name, email, phone, username, password, vehicleType, vehicleName, profileImage, aadharNumber, aadharImage, drivingLicenseNumber, drivingLicenseImage, referralCode];
}

class AuthLogoutRequested extends AuthEvent {}

abstract class AuthState extends Equatable {
  const AuthState();
  @override
  List<Object?> get props => [];
}

class AuthInitial extends AuthState {}
class AuthLoading extends AuthState {}

class AuthAuthenticated extends AuthState {
  final DeliveryPartnerModel profile;
  const AuthAuthenticated(this.profile);
  @override
  List<Object?> get props => [profile];
}

class AuthPendingApproval extends AuthState {
  final DeliveryPartnerModel profile;
  const AuthPendingApproval(this.profile);
  @override
  List<Object?> get props => [profile];
}

class AuthUnauthenticated extends AuthState {}

class AuthError extends AuthState {
  final String message;
  const AuthError(this.message);
  @override
  List<Object?> get props => [message];
}

class AuthBloc extends Bloc<AuthEvent, AuthState> {
  final DeliveryAuthDataSource dataSource;

  AuthBloc({required this.dataSource}) : super(AuthInitial()) {
    on<AuthCheckRequested>(_onCheck);
    on<AuthLoginRequested>(_onLogin);
    on<AuthRegisterRequested>(_onRegister);
    on<AuthLogoutRequested>(_onLogout);
  }

  Future<void> _onCheck(AuthCheckRequested event, Emitter<AuthState> emit) async {
    debugPrint('[AUTH] _onCheck called');
    final loggedIn = await dataSource.isLoggedIn();
    debugPrint('[AUTH] isLoggedIn: $loggedIn');
    if (!loggedIn) { emit(AuthUnauthenticated()); return; }
    try {
      final profile = await dataSource.getProfile();
      debugPrint('[AUTH] Check profile success: ${profile.name}');
      await PushService.uploadToken('/delivery/fcm-token');
      emit(profile.isApproved ? AuthAuthenticated(profile) : AuthPendingApproval(profile));
    } catch (e) {
      debugPrint('[AUTH] Check profile error: $e');
      emit(AuthUnauthenticated());
    }
  }

  Future<void> _onLogin(AuthLoginRequested event, Emitter<AuthState> emit) async {
    debugPrint('[AUTH] _onLogin called with username: ${event.username}');
    emit(AuthLoading());
    debugPrint('[AUTH] AuthLoading emitted');
    try {
      debugPrint('[AUTH] Calling login API...');
      await dataSource.login(username: event.username, password: event.password);
      debugPrint('[AUTH] Login API success, fetching profile...');
      final profile = await dataSource.getProfile();
      debugPrint('[AUTH] Profile fetched: ${profile.name}, approved: ${profile.isApproved}');
      await PushService.uploadToken('/delivery/fcm-token');
      if (profile.isApproved) {
        emit(AuthAuthenticated(profile));
        debugPrint('[AUTH] AuthAuthenticated emitted');
      } else {
        emit(AuthPendingApproval(profile));
        debugPrint('[AUTH] AuthPendingApproval emitted');
      }
    } on Failure catch (f) {
      debugPrint('[AUTH] Failure: $f');
      emit(AuthError(f.message));
    } catch (e) {
      debugPrint('[AUTH] Error: $e');
      emit(AuthError('Login failed: ${e.toString()}'));
    }
  }

  Future<void> _onRegister(AuthRegisterRequested event, Emitter<AuthState> emit) async {
    debugPrint('[AUTH] _onRegister called');
    emit(AuthLoading());
    try {
      await dataSource.register(
        name: event.name, email: event.email, phone: event.phone,
        username: event.username, password: event.password,
        vehicleType: event.vehicleType, vehicleName: event.vehicleName, profileImage: event.profileImage,
        aadharNumber: event.aadharNumber, aadharImage: event.aadharImage,
        drivingLicenseNumber: event.drivingLicenseNumber, drivingLicenseImage: event.drivingLicenseImage,
        referralCode: event.referralCode,
      );
      debugPrint('[AUTH] Register API success, logging in...');
      await dataSource.login(username: event.username, password: event.password);
      debugPrint('[AUTH] Post-register login success, fetching profile...');
      final profile = await dataSource.getProfile();
      emit(AuthPendingApproval(profile));
      debugPrint('[AUTH] AuthPendingApproval emitted after register');
    } on Failure catch (f) {
      emit(AuthError(f.message));
    } catch (e) {
      emit(AuthError('Registration failed: ${e.toString()}'));
    }
  }

  Future<void> _onLogout(AuthLogoutRequested event, Emitter<AuthState> emit) async {
    debugPrint('[AUTH] _onLogout called');
    await dataSource.logout();
    emit(AuthUnauthenticated());
    debugPrint('[AUTH] AuthUnauthenticated emitted');
  }
}
