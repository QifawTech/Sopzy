import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/config/app_config.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/toast.dart';
import '../blocs/auth/auth_bloc.dart';
import '../widgets/auth_widgets.dart';
import '../../domain/usecases/usecases.dart';
import 'home_screen.dart';
import 'register_screen.dart';

class LoginScreen extends StatelessWidget {
  const LoginScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) => sl<AuthBloc>(),
      child: const _LoginView(),
    );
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

  void _submit() async {
    if (!_formKey.currentState!.validate()) return;
    // Whatever is typed counts. No separate save tap needed.
    await AppConfig.setCustomUrl(_urlCtrl.text);
    if (!mounted) return;
    context.read<AuthBloc>().add(AuthLoginRequested(_usernameCtrl.text.trim(), _passwordCtrl.text));
  }

  Future<void> _openHome() async {
    String image = '';
    try {
      final profile = await sl<GetProfile>().call();
      image = profile.profileImage ?? '';
    } catch (_) {}
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => HomeScreen(initialProfileImage: image),
      ),
    );
  }

  Future<void> _saveUrl() async {
    setState(() => _savingUrl = true);
    await AppConfig.setCustomUrl(_urlCtrl.text);
    if (!mounted) return;
    setState(() {
      _savingUrl = false;
      _urlCtrl.text = AppConfig.apiBaseUrl;
    });
    showAppToast(context, 'Backend saved: ${AppConfig.apiBaseUrl}');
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
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthAuthenticated) {
          _openHome();
        }
      },
      builder: (context, state) {
        final isLoading = state is AuthLoading;
        final error = state is AuthError ? state.message : null;
        return AuthShell(
          role: 'CUSTOMER',
          headline: 'Craving something?\nOrder in minutes.',
          tagline: 'Discover stores near you and get your favourites delivered fresh.',
          title: 'Sign in',
          subtitle: 'Welcome back — sign in to keep ordering.',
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
                  loading: isLoading,
                  onPressed: _submit,
                ),
                const SizedBox(height: 10),
                AuthSwitch(
                  prompt: 'New here?',
                  action: 'Create an account',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const RegisterScreen()),
                  ),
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
