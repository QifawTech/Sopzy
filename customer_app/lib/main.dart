import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'core/config/app_config.dart';
import 'core/config/veg_preference.dart';
import 'core/di/injection.dart';
import 'core/push/push_service.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/app_image.dart';
import 'domain/entities/entities.dart';
import 'domain/usecases/usecases.dart';
import 'presentation/blocs/auth/auth_bloc.dart';
import 'presentation/blocs/cart/cart_bloc.dart';
import 'presentation/blocs/home/home_bloc.dart';
import 'presentation/blocs/home/home_prefetch.dart';
import 'presentation/blocs/order/order_bloc.dart';
import 'presentation/screens/login_screen.dart';
import 'presentation/screens/home_screen.dart';
import 'presentation/screens/splash_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppConfig.load();
  await VegPreference.load();
  initDependencies();
  await PushService.init();
  runApp(const SopzyCustomerApp());
}

class SopzyCustomerApp extends StatelessWidget {
  const SopzyCustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => sl<AuthBloc>()..add(AuthCheckRequested())),
        BlocProvider(create: (_) => sl<CartBloc>()),
        BlocProvider(
          lazy: false,
          create: (_) => sl<HomeBloc>()..add(HomeLoadRequested()),
        ),
        BlocProvider(create: (_) => sl<OrderBloc>()),
      ],
      child: MaterialApp(
        title: 'Sopzy',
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
  late final Future<HomeExtras> _extrasFuture;
  late final Future<void> _profileFuture;
  Future<void>? _imagesFuture;
  String _profileImage = '';

  @override
  void initState() {
    super.initState();
    _extrasFuture = HomeExtrasPrefetch.instance.load();
    _profileFuture = _loadProfile();
    Future<void>.delayed(const Duration(seconds: 8), () {
      if (mounted) {
        setState(() => _minDurationDone = true);
      }
    });
  }

  Future<void> _loadProfile() async {
    try {
      final profile = await sl<GetProfile>().call();
      final image = profile.profileImage ?? '';
      _profileImage = image;
      if (image.isNotEmpty) {
        await precacheImage(
          NetworkImage(image),
          context,
        ).timeout(const Duration(seconds: 6)).catchError((_) {});
      }
    } catch (_) {}
  }

  Future<void> _precacheHomeImages(HomeExtras extras, List<Store> stores) {
    final urls = <String>{
      for (final banner in extras.banners)
        if ((banner.image ?? '').isNotEmpty) banner.image!,
      for (final combo in extras.combos) ...[
        if ((combo.image ?? '').isNotEmpty) combo.image!,
        if ((combo.storeLogo ?? '').isNotEmpty) combo.storeLogo!,
      ],
      for (final category in extras.globalCategories)
        if ((category.image ?? '').isNotEmpty) category.image!,
      for (final store in stores)
        if ((store.logo ?? '').isNotEmpty) store.logo!,
    };
    final providers = urls.map(appImageProvider).whereType<ImageProvider>();
    return Future.wait<void>([
      ...providers.map(
        (provider) => precacheImage(
          provider,
          context,
        ).timeout(const Duration(seconds: 6)).catchError((_) {}),
      ),
      precacheImage(
        const AssetImage('assets/home_screen_top_delivery_image_.png'),
        context,
      ).timeout(const Duration(seconds: 6)).catchError((_) {}),
      _warmSvgAssets(const ['assets/sopzy.svg']),
    ]);
  }

  Future<void> _warmSvgAssets(List<String> paths) async {
    for (final path in paths) {
      try {
        final pictureInfo = await vg.loadPicture(
          SvgAssetLoader(path),
          context,
        );
        pictureInfo.picture.dispose();
      } catch (_) {}
    }
  }

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<AuthBloc, AuthState>(
      builder: (context, state) {
        final authReady = state is! AuthInitial && state is! AuthLoading;
        if (state is AuthAuthenticated) {
          return BlocBuilder<HomeBloc, HomeState>(
            builder: (context, homeState) {
              if (homeState is! HomeLoaded && homeState is! HomeError) {
                return const SplashScreen();
              }
              return FutureBuilder<HomeExtras>(
                future: _extrasFuture,
                builder: (context, extrasState) {
                  if (extrasState.connectionState != ConnectionState.done) {
                    return const SplashScreen();
                  }
                  final extras = extrasState.data;
                  if (extras == null) return const SplashScreen();
                  final stores = homeState is HomeLoaded
                      ? homeState.stores
                      : const <Store>[];
                  final imagesFuture = _imagesFuture ??= _precacheHomeImages(
                    extras,
                    stores,
                  );
                  return FutureBuilder<void>(
                    future: Future.wait<void>([imagesFuture, _profileFuture]),
                    builder: (context, combinedState) {
                      if (!_minDurationDone ||
                          combinedState.connectionState !=
                              ConnectionState.done) {
                        return const SplashScreen();
                      }
                      return HomeScreen(initialProfileImage: _profileImage);
                    },
                  );
                },
              );
            },
          );
        }
        if (!_minDurationDone || !authReady) {
          return const SplashScreen();
        }
        return const LoginScreen();
      },
    );
  }
}
