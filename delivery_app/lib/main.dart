import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'core/config/app_config.dart';
import 'core/theme/app_theme.dart';
import 'injection.dart';
import 'push_service.dart';
import 'location_task.dart';
import 'presentation/blocs/auth_bloc.dart';
import 'presentation/blocs/delivery_bloc.dart';
import 'presentation/screens/login_screen.dart';
import 'presentation/screens/register_screen.dart';
import 'presentation/screens/pending_screen.dart';
import 'presentation/screens/active_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppConfig.load();
  initLocationService();
  initDependencies();
  await PushService.init();
  runApp(const SopzyDeliveryApp());
}

class SopzyDeliveryApp extends StatelessWidget {
  const SopzyDeliveryApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => sl<AuthBloc>()..add(AuthCheckRequested())),
        BlocProvider(create: (_) => sl<DeliveryBloc>()),
      ],
      child: MaterialApp(
        title: 'Sopzy Delivery',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light,
        home: const _AppShell(),
      ),
    );
  }
}

class _AppShell extends StatelessWidget {
  const _AppShell();

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthError) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(state.message), backgroundColor: AppColors.danger),
          );
        }
      },
      builder: (context, state) {
        if (state is AuthInitial || state is AuthLoading) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator(color: AppColors.coral)),
          );
        }
        if (state is AuthAuthenticated) {
          return ActiveScreen(profile: state.profile);
        }
        if (state is AuthPendingApproval) {
          return PendingScreen(profile: state.profile);
        }
        return LoginScreen(
          onRegister: () {
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => BlocProvider.value(
                  value: context.read<AuthBloc>(),
                  child: const RegisterScreen(),
                ),
              ),
            );
          },
        );
      },
    );
  }
}
