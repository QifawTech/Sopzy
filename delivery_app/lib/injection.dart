import 'package:get_it/get_it.dart';
import 'core/di/api_client.dart';
import 'data/datasources/datasource.dart';
import 'data/datasources/delivery_datasource.dart';
import 'presentation/blocs/auth_bloc.dart';
import 'presentation/blocs/delivery_bloc.dart';

final sl = GetIt.instance;

void initDependencies() {
  sl.registerLazySingleton<ApiClient>(() => ApiClient());
  sl.registerLazySingleton<DeliveryAuthDataSource>(() => DeliveryAuthDataSource(sl()));
  sl.registerLazySingleton<DeliveryOrderDataSource>(() => DeliveryOrderDataSource(sl()));
  sl.registerFactory(() => AuthBloc(dataSource: sl()));
  sl.registerFactory(() => DeliveryBloc(dataSource: sl()));
}
