import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../core/error/failures.dart';
import '../../../data/datasources/order_datasource.dart';
import '../../../data/models/order_models.dart';
import '../cart/cart_bloc.dart';

String _errorMessage(Object e) =>
    e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

Map<String, dynamic> _linePayload(CartLine l) => {
  'item_id': l.item.id,
  'item_name': l.item.name,
  'item_price': l.unitPrice,
  'quantity': l.quantity,
  'row_total': l.rowTotal,
  if (l.variantName != null) 'variant': l.variantName,
  'addons': l.addons.map((a) => {'name': a.name, 'price': a.price}).toList(),
  if (l.counterId != null) 'counter': l.counterId,
  if (l.counterName != null) 'counter_name': l.counterName,
};

abstract class OrderEvent extends Equatable {
  const OrderEvent();
  @override
  List<Object?> get props => [];
}

class OrderPlaceRequested extends OrderEvent {
  final String storeId;
  final List<CartLine> lines;
  final String address;
  final String phone;
  final double lat;
  final double lng;
  final double walletUse;
  final String? couponCode;
  final String? deliveryCouponCode;
  const OrderPlaceRequested({
    required this.storeId,
    required this.lines,
    required this.address,
    required this.phone,
    required this.lat,
    required this.lng,
    this.walletUse = 0,
    this.couponCode,
    this.deliveryCouponCode,
  });
  @override
  List<Object?> get props => [
    storeId,
    address,
    phone,
    lat,
    lng,
    walletUse,
    couponCode,
    deliveryCouponCode,
  ];
}

class MyOrdersRequested extends OrderEvent {}

class OrderCheckoutRequested extends OrderEvent {
  final String storeId;
  final List<CartLine> lines;
  final String address;
  final String phone;
  final double lat;
  final double lng;
  final double walletUse;
  final String? couponCode;
  final String? deliveryCouponCode;
  const OrderCheckoutRequested({
    required this.storeId,
    required this.lines,
    required this.address,
    required this.phone,
    required this.lat,
    required this.lng,
    this.walletUse = 0,
    this.couponCode,
    this.deliveryCouponCode,
  });
  @override
  List<Object?> get props => [
    storeId,
    address,
    phone,
    lat,
    lng,
    walletUse,
    couponCode,
    deliveryCouponCode,
  ];
}

class MultiStoreCheckoutRequested extends OrderEvent {
  final List<CartLine> lines;
  final String address;
  final String phone;
  final double lat;
  final double lng;
  final double walletUse;
  const MultiStoreCheckoutRequested({
    required this.lines,
    required this.address,
    required this.phone,
    required this.lat,
    required this.lng,
    this.walletUse = 0,
  });
  @override
  List<Object?> get props => [lines, address, phone, lat, lng, walletUse];
}

class OrderDetailRequested extends OrderEvent {
  final String orderId;
  const OrderDetailRequested(this.orderId);
  @override
  List<Object?> get props => [orderId];
}

abstract class OrderState extends Equatable {
  const OrderState();
  @override
  List<Object?> get props => [];
}

class OrderInitial extends OrderState {}

class OrderPlacing extends OrderState {}

class OrderPlaced extends OrderState {
  final CustomerOrderModel order;
  const OrderPlaced(this.order);
  @override
  List<Object?> get props => [order.orderId];
}

class OrderCheckoutReady extends OrderState {
  final String redirectUrl;
  final String ref;
  const OrderCheckoutReady(this.redirectUrl, this.ref);
  @override
  List<Object?> get props => [redirectUrl, ref];
}

class OrderCheckoutDone extends OrderState {
  final String orderId;
  const OrderCheckoutDone(this.orderId);
  @override
  List<Object?> get props => [orderId];
}

class MultiStoreCheckoutReady extends OrderState {
  final String redirectUrl;
  final String ref;
  const MultiStoreCheckoutReady(this.redirectUrl, this.ref);
  @override
  List<Object?> get props => [redirectUrl, ref];
}

class MultiStoreCheckoutDone extends OrderState {
  final String groupId;
  const MultiStoreCheckoutDone(this.groupId);
  @override
  List<Object?> get props => [groupId];
}

class MyOrdersLoaded extends OrderState {
  final List<CustomerOrderModel> orders;
  const MyOrdersLoaded(this.orders);
  @override
  List<Object?> get props => [orders];
}

class OrderDetailLoaded extends OrderState {
  final CustomerOrderModel order;
  const OrderDetailLoaded(this.order);
  @override
  List<Object?> get props => [
    order.orderId,
    order.status,
    order.riderLat,
    order.riderLng,
    order.foodRating,
    order.deliveryRating,
    ...order.items.map((i) => '${i.itemId}:${i.rated}:${i.ratingStars}'),
  ];
}

class OrderError extends OrderState {
  final String message;
  const OrderError(this.message);
  @override
  List<Object?> get props => [message];
}

class OrderBloc extends Bloc<OrderEvent, OrderState> {
  final OrderRemoteDataSource dataSource;
  OrderBloc({required this.dataSource}) : super(OrderInitial()) {
    on<OrderPlaceRequested>((event, emit) async {
      emit(OrderPlacing());
      try {
        final total = event.lines.fold(0.0, (s, l) => s + l.rowTotal);
        final order = await dataSource.placeOrder(
          storeId: event.storeId,
          items: event.lines.map(_linePayload).toList(),
          orderTotal: total,
          address: event.address,
          phone: event.phone,
          lat: event.lat,
          lng: event.lng,
          walletUse: event.walletUse,
          couponCode: event.couponCode,
          deliveryCouponCode: event.deliveryCouponCode,
        );
        emit(OrderPlaced(order));
      } catch (e) {
        emit(OrderError(_errorMessage(e)));
      }
    });
    on<MyOrdersRequested>((event, emit) async {
      try {
        emit(MyOrdersLoaded(await dataSource.myOrders()));
      } catch (e) {
        emit(OrderError(_errorMessage(e)));
      }
    });
    on<OrderCheckoutRequested>((event, emit) async {
      emit(OrderPlacing());
      try {
        final total = event.lines.fold(0.0, (s, l) => s + l.rowTotal);
        final res = await dataSource.shopCheckout(
          storeId: event.storeId,
          items: event.lines.map(_linePayload).toList(),
          orderTotal: total,
          address: event.address,
          phone: event.phone,
          lat: event.lat,
          lng: event.lng,
          walletUse: event.walletUse,
          couponCode: event.couponCode,
          deliveryCouponCode: event.deliveryCouponCode,
        );
        // Wallet covered it all: born paid already.
        if (res['state'] == 'COMPLETED' &&
            (res['order_id']?.toString() ?? '').isNotEmpty) {
          emit(OrderCheckoutDone(res['order_id'].toString()));
          return;
        }
        final url = res['redirect_url']?.toString() ?? '';
        final ref = res['ref']?.toString() ?? '';
        if (url.isEmpty || ref.isEmpty) throw Exception('pay link');
        emit(OrderCheckoutReady(url, ref));
      } catch (e) {
        emit(OrderError(_errorMessage(e)));
      }
    });
    on<MultiStoreCheckoutRequested>((event, emit) async {
      emit(OrderPlacing());
      try {
        final stores = <String, List<Map<String, dynamic>>>{};
        for (final line in event.lines) {
          stores.putIfAbsent(line.storeId, () => []).add(_linePayload(line));
        }
        final res = await dataSource.multiCheckout(
          stores: stores,
          address: event.address,
          phone: event.phone,
          lat: event.lat,
          lng: event.lng,
          walletUse: event.walletUse,
        );
        if (res['state'] == 'COMPLETED' &&
            (res['group_id']?.toString() ?? '').isNotEmpty) {
          emit(MultiStoreCheckoutDone(res['group_id'].toString()));
          return;
        }
        final url = res['redirect_url']?.toString() ?? '';
        final ref = res['ref']?.toString() ?? '';
        if (url.isEmpty || ref.isEmpty) throw Exception('pay link');
        emit(MultiStoreCheckoutReady(url, ref));
      } catch (e) {
        emit(OrderError(_errorMessage(e)));
      }
    });
    on<OrderDetailRequested>((event, emit) async {
      try {
        emit(OrderDetailLoaded(await dataSource.orderDetail(event.orderId)));
      } catch (e) {
        // Never spin forever. Show the real reason with Retry.
        emit(OrderError(_errorMessage(e)));
      }
    });
  }
}
