import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/auth_bloc.dart';

class LoginScreen extends StatelessWidget {
  final VoidCallback? onRegister;
  const LoginScreen({super.key, this.onRegister});

  @override
  Widget build(BuildContext context) {
    return const _LoginView();
  }
}

class _LoginView extends StatefulWidget {
  const _LoginView();

  @override
  State<_LoginView> createState() => _LoginViewState();
}

class _LoginViewState extends State<_LoginView> {
  final _formKey = GlobalKey<FormState>();
  final _usernameCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _urlCtrl = TextEditingController(text: AppConfig.customUrl ?? AppConfig.apiBaseUrl);
  bool _obscure = true;
  bool _savingUrl = false;

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    context.read<AuthBloc>().add(AuthLoginRequested(_usernameCtrl.text.trim(), _passwordCtrl.text));
  }

  Future<void> _saveUrl() async {
    setState(() => _savingUrl = true);
    await AppConfig.setCustomUrl(_urlCtrl.text);
    if (!mounted) return;
    setState(() {
      _savingUrl = false;
      _urlCtrl.text = AppConfig.apiBaseUrl;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Backend saved: ${AppConfig.apiBaseUrl}')),
    );
  }

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    _urlCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final loginScreen = context.findAncestorWidgetOfExactType<LoginScreen>();
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthError) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(state.message), backgroundColor: AppColors.danger));
        }
      },
      builder: (context, state) {
        final loading = state is AuthLoading;
        return Scaffold(
          body: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SizedBox(height: 40),
                    const Center(child: Icon(Icons.delivery_dining, color: AppColors.coral, size: 64)),
                    const SizedBox(height: 16),
                    const Text('Sopzy Delivery', textAlign: TextAlign.center, style: TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: AppColors.navy)),
                    const SizedBox(height: 4),
                    const Text('Sign in to start delivering', textAlign: TextAlign.center, style: TextStyle(color: AppColors.subtle, fontSize: 14)),
                    const SizedBox(height: 36),
                    TextFormField(
                      controller: _usernameCtrl,
                      decoration: const InputDecoration(labelText: 'Username', prefixIcon: Icon(Icons.person_outline)),
                      validator: (v) => v == null || v.trim().isEmpty ? 'Required' : null,
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _passwordCtrl,
                      obscureText: _obscure,
                      decoration: InputDecoration(
                        labelText: 'Password', prefixIcon: const Icon(Icons.lock_outline),
                        suffixIcon: IconButton(
                          icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        ),
                      ),
                      validator: (v) => v == null || v.isEmpty ? 'Required' : null,
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _urlCtrl,
                      keyboardType: TextInputType.url,
                      decoration: const InputDecoration(
                        labelText: 'Backend URL (temp for testing)',
                        hintText: 'https://xyz.trycloudflare.com',
                        prefixIcon: Icon(Icons.link_outlined),
                      ),
                    ),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: _savingUrl ? null : _saveUrl,
                        child: Text(_savingUrl ? 'Saving...' : 'Save URL'),
                      ),
                    ),
                    const SizedBox(height: 10),
                    ElevatedButton(
                      onPressed: loading ? null : _submit,
                      child: loading ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                          : const Text('Sign In'),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Text("Don't have an account? ", style: TextStyle(color: AppColors.subtle)),
                        TextButton(
                          onPressed: () => loginScreen?.onRegister?.call(),
                          child: const Text('Register', style: TextStyle(color: AppColors.coral, fontWeight: FontWeight.w600)),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
