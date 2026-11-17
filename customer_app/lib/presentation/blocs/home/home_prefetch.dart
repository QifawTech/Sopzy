import '../../../core/config/veg_preference.dart';
import '../../../core/di/injection.dart';
import '../../../data/datasources/remote_datasources.dart';
import '../../../data/models/models.dart';

class HomeExtras {
  final List<BannerModel> banners;
  final List<MenuItemModel> combos;
  final List<String> homeCategories;
  final List<GlobalCategoryModel> globalCategories;

  const HomeExtras({
    required this.banners,
    required this.combos,
    required this.homeCategories,
    required this.globalCategories,
  });
}

class HomeExtrasPrefetch {
  HomeExtrasPrefetch._();

  static final instance = HomeExtrasPrefetch._();

  HomeExtras? data;
  Future<HomeExtras>? _future;

  Future<HomeExtras> load() {
    final cached = data;
    if (cached != null) return Future.value(cached);
    return _future ??= _fetch();
  }

  Future<HomeExtras> refresh() {
    data = null;
    _future = null;
    return load();
  }

  Future<HomeExtras> _fetch() async {
    final ds = sl<StoreRemoteDataSource>();
    const timeout = Duration(seconds: 6);
    final results = await Future.wait<Object?>([
      ds.getGlobalBanners().timeout(timeout).catchError((_) => <BannerModel>[]),
      ds
          .getHomeCombos(veg: VegPreference.wire)
          .timeout(timeout)
          .catchError((_) => <MenuItemModel>[]),
      ds.getHomeCategories().timeout(timeout).catchError((_) => <String>[]),
      ds
          .getGlobalCategories()
          .timeout(timeout)
          .catchError((_) => <GlobalCategoryModel>[]),
    ]);

    final extras = HomeExtras(
      banners: results[0] as List<BannerModel>,
      combos: results[1] as List<MenuItemModel>,
      homeCategories: results[2] as List<String>,
      globalCategories: results[3] as List<GlobalCategoryModel>,
    );
    data = extras;
    return extras;
  }
}
