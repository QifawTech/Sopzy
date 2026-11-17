import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/auth_bloc.dart';
import '../widgets/auth_widgets.dart';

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
    return BlocBuilder<AuthBloc, AuthState>(
      builder: (context, state) {
        final loading = state is AuthLoading;
        final error = state is AuthError ? state.message : null;
        return AuthShell(
          brand: 'Sopzy Rider',
          role: 'RIDER',
          icon: Icons.delivery_dining,
          headline: 'Ready to ride?\nEarn on every trip.',
          tagline: 'Sign in to see delivery requests near you.',
          title: 'Sign in',
          subtitle: 'Welcome back, partner.',
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AuthField(
                  controller: _usernameCtrl,
                  label: 'Username',
                  hint: 'your username',
                  icon: Icons.person_outline,
                  validator: (v) => v == null || v.trim().isEmpty ? 'Username is required' : null,
                ),
                AuthField(
                  controller: _passwordCtrl,
                  label: 'Password',
                  hint: 'Enter your password',
                  icon: Icons.lock_outline,
                  password: true,
                  validator: (v) => v == null || v.isEmpty ? 'Password is required' : null,
                ),
                if (error != null) AuthErrorBanner(error),
                AuthButton(
                  label: 'Sign In',
                  loading: loading,
                  onPressed: _submit,
                ),
                const SizedBox(height: 10),
                AuthSwitch(
                  prompt: 'New here?',
                  action: 'Apply as a delivery partner',
                  onTap: () => loginScreen?.onRegister?.call(),
                ),
                const Divider(height: 32, color: AppColors.cardBorder),
                AuthField(
                  controller: _urlCtrl,
                  label: 'Backend URL',
                  hint: 'https://xyz.trycloudflare.com',
                  icon: Icons.link_outlined,
                  keyboardType: TextInputType.url,
                ),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: _savingUrl ? null : _saveUrl,
                    child: Text(_savingUrl ? 'Saving...' : 'Save URL'),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
