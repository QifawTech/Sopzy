import 'package:get_it/get_it.dart';
import '../../data/datasources/api_client.dart';
import '../../data/datasources/order_datasource.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/datasources/voice_token_datasource.dart';
import '../../data/datasources/wishlist_datasource.dart';
import '../../data/repositories/repository_impl.dart';
import '../../domain/repositories/repositories.dart';
import '../../domain/usecases/usecases.dart';
import '../../presentation/blocs/auth/auth_bloc.dart';
import '../../presentation/blocs/cart/cart_bloc.dart';
import '../../presentation/blocs/order/order_bloc.dart';
import '../../presentation/blocs/home/home_bloc.dart';
import '../../presentation/blocs/store/store_bloc.dart';
import '../../presentation/blocs/wishlist/wishlist_store.dart';

final sl = GetIt.instance;

void initDependencies() {
  // Core
  sl.registerLazySingleton<ApiClient>(() => ApiClient());

  // Data sources
  sl.registerLazySingleton<StoreRemoteDataSource>(() => StoreRemoteDataSource(sl()));
  sl.registerLazySingleton<AuthRemoteDataSource>(() => AuthRemoteDataSource(sl()));
  sl.registerLazySingleton<OrderRemoteDataSource>(() => OrderRemoteDataSource(sl()));
  // The voice token call does not use ApiClient: it goes to the voice platform,
  // not to Sopzy, so it shares neither the base URL nor the JWT refresh logic.
  sl.registerLazySingleton<VoiceTokenDataSource>(() => VoiceTokenDataSource());
  sl.registerLazySingleton<WishlistRemoteDataSource>(() => WishlistRemoteDataSource(sl()));
  sl.registerLazySingleton<WishlistStore>(() => WishlistStore(sl()));

  // Repositories
  sl.registerLazySingleton<StoreRepository>(() => StoreRepositoryImpl(sl()));
  sl.registerLazySingleton<AuthRepository>(() => AuthRepositoryImpl(sl(), sl()));

  // Use cases
  sl.registerLazySingleton(() => GetAllStores(sl()));
  sl.registerLazySingleton(() => GetCategories(sl()));
  sl.registerLazySingleton(() => GetMenuItems(sl()));
  sl.registerLazySingleton(() => SearchAll(sl()));
  sl.registerLazySingleton(() => SearchStores(sl()));
  sl.registerLazySingleton(() => SearchItems(sl()));
  sl.registerLazySingleton(() => SearchCategories(sl()));
  sl.registerLazySingleton(() => Login(sl()));
  sl.registerLazySingleton(() => Register(sl()));
  sl.registerLazySingleton(() => Logout(sl()));
  sl.registerLazySingleton(() => IsLoggedIn(sl()));
  sl.registerLazySingleton(() => GetProfile(sl()));
  sl.registerLazySingleton(() => UpdateProfile(sl()));
  sl.registerLazySingleton(() => GetAddresses(sl()));
  sl.registerLazySingleton(() => SaveAddress(sl()));
  sl.registerLazySingleton(() => DeleteAddress(sl()));

  // BLoCs
  sl.registerFactory(() => AuthBloc(login: sl(), register: sl(), logout: sl(), isLoggedIn: sl()));
  sl.registerFactory(() => CartBloc());
  sl.registerFactory(() => OrderBloc(dataSource: sl()));
  sl.registerFactory(() => HomeBloc(getAllStores: sl(), searchAll: sl()));
  sl.registerFactory(() => StoreBloc(getCategories: sl(), getMenuItems: sl(), searchItems: sl()));
}
