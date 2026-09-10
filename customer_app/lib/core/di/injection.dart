import 'package:get_it/get_it.dart';
import '../../data/datasources/api_client.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/repositories/repository_impl.dart';
import '../../domain/repositories/repositories.dart';
import '../../domain/usecases/usecases.dart';
import '../../presentation/blocs/auth/auth_bloc.dart';
import '../../presentation/blocs/home/home_bloc.dart';
import '../../presentation/blocs/store/store_bloc.dart';

final sl = GetIt.instance;

void initDependencies() {
  // Core
  sl.registerLazySingleton<ApiClient>(() => ApiClient());

  // Data sources
  sl.registerLazySingleton<StoreRemoteDataSource>(() => StoreRemoteDataSource(sl()));
  sl.registerLazySingleton<AuthRemoteDataSource>(() => AuthRemoteDataSource(sl()));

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

  // BLoCs
  sl.registerFactory(() => AuthBloc(login: sl(), register: sl(), logout: sl(), isLoggedIn: sl()));
  sl.registerFactory(() => HomeBloc(getAllStores: sl(), searchAll: sl()));
  sl.registerFactory(() => StoreBloc(getCategories: sl(), getMenuItems: sl(), searchItems: sl()));
}
