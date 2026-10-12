import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/order_models.dart';
import '../blocs/order/order_bloc.dart';
import 'tracking_screen.dart';

class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  // Last good list stays on screen during refresh or when the shared
  // OrderBloc switches to tracking/detail states. Like Swiggy. No blink.
  List<CustomerOrderModel>? _cached;
  String? _error;

  @override
  void initState() {
    super.initState();
    context.read<OrderBloc>().add(MyOrdersRequested());
  }

  void _retry() {
    setState(() => _error = null);
    context.read<OrderBloc>().add(MyOrdersRequested());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Orders')),
      body: BlocConsumer<OrderBloc, OrderState>(
        listener: (context, state) {
          if (state is MyOrdersLoaded) {
            setState(() {
              _cached = state.orders;
              _error = null;
            });
          } else if (state is OrderError) {
            setState(() => _error = state.message);
          }
        },
        builder: (context, state) {
          final orders = _cached ?? (state is MyOrdersLoaded ? state.orders : null);
          if (orders != null) {
            if (orders.isEmpty) {
              return const Center(
                  child: Text('No orders yet', style: TextStyle(color: AppColors.subtle)));
            }
            return RefreshIndicator(
              color: AppColors.coral,
              onRefresh: () async => context.read<OrderBloc>().add(MyOrdersRequested()),
              child: ListView.builder(
                padding: const EdgeInsets.all(12),
                itemCount: orders.length,
                itemBuilder: (context, i) {
                  final o = orders[i];
                  return Card(
                    child: ListTile(
                      title: Text(o.orderId, style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text('${o.status.replaceAll('_', ' ')} · Rs.${o.orderTotal.toStringAsFixed(0)}'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => TrackingScreen(orderId: o.orderId)),
                      ),
                    ),
                  );
                },
              ),
            );
          }
          if (_error != null) {
            return Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(_error!, textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  ElevatedButton(
                    onPressed: _retry,
                    child: const Text('Retry'),
                  ),
                ],
              ),
            );
          }
          // Grey placeholder rows on very first open. Like Swiggy.
          return ListView.builder(
            padding: const EdgeInsets.all(12),
            itemCount: 4,
            itemBuilder: (_, _) => Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(height: 16, width: 120, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                    const SizedBox(height: 8),
                    Container(height: 12, width: double.infinity, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
