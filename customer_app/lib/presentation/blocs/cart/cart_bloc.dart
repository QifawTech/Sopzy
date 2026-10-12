import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../domain/entities/entities.dart';

class CartLine extends Equatable {
  final MenuItem item;
  final String? variantName;
  final double? variantPrice;
  final List<ItemOption> addons;
  final int quantity;

  const CartLine(
    this.item,
    this.quantity, {
    this.variantName,
    this.variantPrice,
    this.addons = const [],
  });

  double get unitPrice =>
      item.priceAfterDiscount(variantPrice ?? item.price) + addons.fold(0.0, (s, a) => s + a.price);

  double get rowTotal => unitPrice * quantity;

  // Same dish with a different size/extras is its own row. Same as POS.
  String get key =>
      [item.id, variantName ?? '', addons.map((a) => a.name).join('+')].join('|');

  String get comboLabel => [
        if (variantName != null && variantName!.isNotEmpty) variantName!,
        if (addons.isNotEmpty) addons.map((a) => a.name).join(', '),
      ].join(' · ');

  @override
  List<Object?> get props => [key, quantity];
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
  const CartItemAdded(
    this.item,
    this.storeId, {
    this.variantName,
    this.variantPrice,
    this.addons = const [],
    this.quantity = 1,
  });
  @override
  List<Object?> get props => [item.id, storeId, variantName, addons, quantity];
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
  @override
  List<Object?> get props => [lines, storeId];
}

class CartBloc extends Bloc<CartEvent, CartState> {
  CartBloc() : super(const CartState([])) {
    on<CartItemAdded>((event, emit) {
      // One store per cart — switching stores restarts the cart.
      var lines = (state.storeId.isNotEmpty && state.storeId != event.storeId)
          ? <CartLine>[]
          : List<CartLine>.from(state.lines);
      final newline = CartLine(
        event.item,
        event.quantity,
        variantName: event.variantName,
        variantPrice: event.variantPrice,
        addons: event.addons,
      );
      final idx = lines.indexWhere((l) => l.key == newline.key);
      if (idx >= 0) {
        final old = lines[idx];
        lines[idx] = CartLine(old.item, old.quantity + event.quantity,
            variantName: old.variantName, variantPrice: old.variantPrice, addons: old.addons);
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
        lines = lines.map((l) => l.key == event.lineKey ? CartLine(
              l.item, event.quantity,
              variantName: l.variantName, variantPrice: l.variantPrice, addons: l.addons,
            ) : l).toList();
      }
      emit(CartState(lines, state.storeId));
    });
    on<CartCleared>((event, emit) => emit(const CartState([])));
  }
}
