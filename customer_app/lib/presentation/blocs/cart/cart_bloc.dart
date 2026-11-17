import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../core/config/multi_store_config.dart';
import '../../../domain/entities/entities.dart';

class CartLine extends Equatable {
  final MenuItem item;
  final String? variantName;
  final double? variantPrice;
  final List<ItemOption> addons;
  final int quantity;
  final String storeId;
  final String? storeName;
  final String? storeLogo;
  final String? storeType;
  final String? counterId;
  final String? counterName;

  const CartLine(
    this.item,
    this.quantity, {
    this.storeId = '',
    this.storeName,
    this.storeLogo,
    this.storeType,
    this.variantName,
    this.variantPrice,
    this.addons = const [],
    this.counterId,
    this.counterName,
  });

  double get unitPrice =>
      item.priceAfterDiscount(variantPrice ?? item.price) +
      addons.fold(0.0, (s, a) => s + a.price);

  double get rowTotal => unitPrice * quantity;

  // Same dish with a different size/extras is its own row. Same as POS.
  String get key => [
    storeId,
    counterId ?? '',
    item.id,
    variantName ?? '',
    addons.map((a) => a.name).join('+'),
  ].join('|');

  String get comboLabel => [
    if (variantName != null && variantName!.isNotEmpty) variantName!,
    if (addons.isNotEmpty) addons.map((a) => a.name).join(', '),
  ].join(' · ');

  @override
  List<Object?> get props => [key, quantity, counterName];
}

abstract class CartEvent extends Equatable {
  const CartEvent();
  @override
  List<Object?> get props => [];
}

class CartItemAdded extends CartEvent {
  final MenuItem item;
  final String storeId;
  final String? variantName;
  final double? variantPrice;
  final List<ItemOption> addons;
  final int quantity;
  final String? storeName;
  final String? storeLogo;
  final String? storeType;
  final String? counterId;
  final String? counterName;
  const CartItemAdded(
    this.item,
    this.storeId, {
    this.storeName,
    this.storeLogo,
    this.storeType,
    this.variantName,
    this.variantPrice,
    this.addons = const [],
    this.quantity = 1,
    this.counterId,
    this.counterName,
  });
  @override
  List<Object?> get props => [
    item.id,
    storeId,
    variantName,
    addons,
    quantity,
    counterId,
  ];
}

class CartQuantitySet extends CartEvent {
  final String lineKey;
  final int quantity;
  const CartQuantitySet(this.lineKey, this.quantity);
  @override
  List<Object?> get props => [lineKey, quantity];
}

class CartCleared extends CartEvent {}

class CartState extends Equatable {
  final List<CartLine> lines;
  final String storeId;
  const CartState(this.lines, [this.storeId = '']);
  double get total => lines.fold(0, (s, l) => s + l.rowTotal);
  int get count => lines.fold(0, (s, l) => s + l.quantity);
  List<String> get storeIds =>
      lines.map((l) => l.storeId).where((s) => s.isNotEmpty).toSet().toList();
  bool get isMultiStore => storeIds.length > 1;
  @override
  List<Object?> get props => [lines, storeId];
}

String? cartStoreLimitMessage(CartState cart, String storeId) {
  if (storeId.isEmpty || cart.lines.isEmpty) return null;
  if (cart.storeIds.contains(storeId)) return null;
  if (!MultiStoreConfig.enabled) return 'Multi-store ordering is off';
  if (cart.storeIds.length >= MultiStoreConfig.maxStores) {
    final n = MultiStoreConfig.maxStores;
    return 'You can combine up to $n store${n == 1 ? '' : 's'}. '
        'Remove one store first.';
  }
  return null;
}

class CartBloc extends Bloc<CartEvent, CartState> {
  CartBloc() : super(const CartState([])) {
    on<CartItemAdded>((event, emit) {
      // Multiple stores live together. Backend enforces distance limits.
      final lines = List<CartLine>.from(state.lines);
      final newline = CartLine(
        event.item,
        event.quantity,
        storeId: event.storeId,
        storeName: event.storeName ?? event.item.storeName,
        storeLogo: event.storeLogo ?? event.item.storeLogo,
        storeType: event.storeType,
        variantName: event.variantName,
        variantPrice: event.variantPrice,
        addons: event.addons,
        counterId: event.counterId,
        counterName: event.counterName,
      );
      final idx = lines.indexWhere((l) => l.key == newline.key);
      if (idx >= 0) {
        final old = lines[idx];
        lines[idx] = CartLine(
          old.item,
          old.quantity + event.quantity,
          storeId: old.storeId,
          storeName: old.storeName,
          storeLogo: old.storeLogo,
          storeType: old.storeType,
          variantName: old.variantName,
          variantPrice: old.variantPrice,
          addons: old.addons,
          counterId: old.counterId,
          counterName: old.counterName,
        );
      } else {
        lines.add(newline);
      }
      emit(CartState(lines, event.storeId));
    });
    on<CartQuantitySet>((event, emit) {
      var lines = List<CartLine>.from(state.lines);
      if (event.quantity <= 0) {
        lines = lines.where((l) => l.key != event.lineKey).toList();
      } else {
        lines = lines
            .map(
              (l) => l.key == event.lineKey
                  ? CartLine(
                      l.item,
                      event.quantity,
                      storeId: l.storeId,
                      storeName: l.storeName,
                      storeLogo: l.storeLogo,
                      storeType: l.storeType,
                      variantName: l.variantName,
                      variantPrice: l.variantPrice,
                      addons: l.addons,
                      counterId: l.counterId,
                      counterName: l.counterName,
                    )
                  : l,
            )
            .toList();
      }
      emit(CartState(lines, state.storeId));
    });
    on<CartCleared>((event, emit) => emit(const CartState([])));
  }
}
