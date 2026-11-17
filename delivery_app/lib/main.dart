import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:lottie/lottie.dart';
import 'core/config/app_config.dart';
import 'core/di/api_client.dart';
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

LottieComposition? _splashComposition;

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppConfig.load();
  initLocationService();
  initDependencies();
  await sl<ApiClient>().init();
  try {
    _splashComposition = await LottieComposition.fromByteData(
      await rootBundle.load('assets/sopzy_rider_splash.lottie'),
    );
  } catch (_) {}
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
        BlocProvider(
          lazy: false,
          create: (_) => sl<DeliveryBloc>()..add(DeliveriesLoadRequested()),
        ),
      ],
      child: MaterialApp(
        title: 'Sopzy Delivery',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light,
        home: const _SplashGate(),
      ),
    );
  }
}

class _SplashGate extends StatefulWidget {
  const _SplashGate();

  @override
  State<_SplashGate> createState() => _SplashGateState();
}

class _SplashGateState extends State<_SplashGate> {
  bool _minDurationDone = false;
  bool _splashDone = false;
  bool _homeShown = false;
  bool _reloadAfterLogin = false;
  bool _coldDeliveryRetried = false;
  bool _loginDeliveryRetried = false;
  Future<void>? _assetsFuture;

  @override
  void initState() {
    super.initState();
    Future<void>.delayed(const Duration(seconds: 8), () {
      if (mounted) setState(() => _minDurationDone = true);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _assetsFuture ??= _precacheDeliveryAssets();
  }

  Future<void> _precacheDeliveryAssets() async {
    try {
      await Future.wait<void>([
        precacheImage(
          const AssetImage('assets/home_screen_top_delivery_image_.png'),
          context,
        ),
        _warmSvgAsset('assets/sopzy_rider.svg'),
      ]);
    } catch (_) {}
  }

  Future<void> _warmSvgAsset(String path) async {
    try {
      final pictureInfo = await vg.loadPicture(SvgAssetLoader(path), context);
      pictureInfo.picture.dispose();
    } catch (_) {}
  }

  void _retryDelivery() {
    Future<void>.microtask(() {
      if (!mounted) return;
      context.read<DeliveryBloc>().add(DeliveriesLoadRequested());
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<void>(
      future: _assetsFuture,
      builder: (context, assetsState) {
        return _buildContent(
          context,
          assetsReady: assetsState.connectionState == ConnectionState.done,
        );
      },
    );
  }

  Widget _buildContent(BuildContext context, {required bool assetsReady}) {
    return BlocBuilder<AuthBloc, AuthState>(
      builder: (context, authState) {
        return BlocBuilder<DeliveryBloc, DeliveryState>(
          builder: (context, deliveryState) {
            final authReady =
                authState is! AuthInitial && authState is! AuthLoading;
            final authenticated = authState is AuthAuthenticated;

            if (!_splashDone) {
              if (!assetsReady || !_minDurationDone || !authReady) {
                return const _SplashScreen();
              }
              if (authenticated) {
                if (deliveryState is! DeliveryLoaded) {
                  if (deliveryState is DeliveryError) {
                    if (!_coldDeliveryRetried) {
                      _coldDeliveryRetried = true;
                      _retryDelivery();
                      return const _SplashScreen();
                    }
                    // Retry failed too: fall through with placeholders.
                  } else {
                    return const _SplashScreen();
                  }
                }
                _splashDone = true;
                _homeShown = true;
                return ActiveScreen(profile: authState.profile);
              }
              _splashDone = true;
            }

            if (authenticated) {
              if (_homeShown) {
                return ActiveScreen(profile: authState.profile);
              }
              if (deliveryState is! DeliveryLoaded) {
                if (!_reloadAfterLogin) {
                  _reloadAfterLogin = true;
                  _retryDelivery();
                  return const _SplashScreen();
                }
                if (deliveryState is DeliveryError) {
                  if (!_loginDeliveryRetried) {
                    _loginDeliveryRetried = true;
                    _retryDelivery();
                    return const _SplashScreen();
                  }
                  // Retry failed too: fall through with placeholders.
                } else {
                  return const _SplashScreen();
                }
              }
              _homeShown = true;
              return ActiveScreen(profile: authState.profile);
            }

            _homeShown = false;
            _reloadAfterLogin = false;
            _loginDeliveryRetried = false;

            if (authState is AuthPendingApproval) {
              return PendingScreen(profile: authState.profile);
            }
            return _buildLogin(context);
          },
        );
      },
    );
  }

  Widget _buildLogin(BuildContext context) {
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
  }
}

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    final composition = _splashComposition;
    return Scaffold(
      backgroundColor: AppColors.white,
      body: Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 48),
          child: composition != null
              ? Lottie(
                  composition: composition,
                  width: 240,
                  fit: BoxFit.contain,
                  repeat: false,
                )
              : SvgPicture.asset(
                  'assets/sopzy_rider_splash.svg',
                  width: 240,
                  fit: BoxFit.contain,
                  semanticsLabel: 'Sopzy Rider',
                ),
        ),
      ),
    );
  }
}
